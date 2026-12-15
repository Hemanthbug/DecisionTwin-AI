from pathlib import Path
import json
import re
import subprocess


ROOT = Path(__file__).resolve().parents[1]

MAX_FILE_SIZE = 10 * 1024 * 1024

DEMO_PATH = (
    ROOT / "frontend/public/data/decisiontwin-demo.json"
)


SECRET_PATTERNS = {
    "AWS access key pattern": re.compile(
        r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"
    ),

    "GitHub token pattern": re.compile(
        r"\b(?:gh[pousr]_[A-Za-z0-9]{30,}"
        r"|github_pat_[A-Za-z0-9_]{30,})\b"
    ),

    "Private key pattern": re.compile(
        r"-----BEGIN "
        r"(?:[A-Z]+ )*PRIVATE KEY-----"
    ),

    "API secret pattern": re.compile(
        r"""(?im)^\s*(?:AWS_SECRET_ACCESS_KEY|"""
        r"""OPENAI_API_KEY|STRIPE_SECRET_KEY)"""
        r"""\s*[:=]\s*["']?[A-Za-z0-9_+/=-]{20,}"""
    ),
}


PRIVATE_DATA_KEYS = {
    "customerid",
    "invoiceid",
    "invoiceno",
    "invoicenumber",
    "transactionid",
    "email",
    "phonenumber",
    "password",
    "accesstoken",
}


def git_files():

    result = subprocess.run(
        [
            "git",
            "ls-files",
            "--cached",
            "--others",
            "--exclude-standard",
            "-z",
        ],

        cwd=ROOT,
        capture_output=True,
        check=True,
    )

    return sorted({
        name
        for name in result.stdout.decode().split("\0")
        if name
    })


def prohibited_path(relative_path):

    path = Path(relative_path)

    parts = set(path.parts)

    if parts.intersection({
        ".venv",
        ".tools",
        ".aws",
        "node_modules",
        "test-results",
        "playwright-report",
    }):
        return True

    if relative_path.startswith((
        "data/raw/",
        "data/interim/",
        "data/processed/",
        "frontend/dist/",
    )):
        return True

    if path.suffix.lower() in {
        ".duckdb",
        ".wal",
        ".xlsx",
    }:
        return True

    if path.name == ".env":
        return True

    if (
        path.name.startswith(".env.")
        and path.name not in {
            ".env.example",
            ".env.sample",
            ".env.template",
        }
    ):
        return True

    return False


def inspect_files(files):

    findings = []

    for name in files:

        path = ROOT / name

        if prohibited_path(name):

            findings.append({
                "file": name,
                "issue": "Prohibited release artifact",
            })

        if path.is_symlink():

            findings.append({
                "file": name,
                "issue": "Symlink requires manual review",
            })

            continue

        if not path.is_file():
            continue

        if path.stat().st_size > MAX_FILE_SIZE:

            findings.append({
                "file": name,
                "issue": "File exceeds 10 MiB",
            })

            continue

        try:
            content = path.read_text(
                encoding="utf-8"
            )
        except UnicodeDecodeError:
            continue

        for description, pattern in SECRET_PATTERNS.items():

            if pattern.search(content):

                findings.append({
                    "file": name,
                    "issue": description,
                })

    return findings


def inspect_json_keys(value, location="$"):

    findings = []

    if isinstance(value, dict):

        for key, child in value.items():

            normalized = re.sub(
                r"[^a-z0-9]",
                "",
                key.lower(),
            )

            child_location = f"{location}.{key}"

            if normalized in PRIVATE_DATA_KEYS:

                findings.append(
                    child_location
                )

            findings.extend(
                inspect_json_keys(
                    child,
                    child_location,
                )
            )

    elif isinstance(value, list):

        for index, child in enumerate(value):

            findings.extend(
                inspect_json_keys(
                    child,
                    f"{location}[{index}]",
                )
            )

    return findings


def inspect_demo_data():

    payload = json.loads(
        DEMO_PATH.read_text()
    )

    products = payload["products"]

    private_fields = inspect_json_keys(
        payload
    )

    if len(products) != 20:

        raise ValueError(
            "Unexpected demo product count."
        )

    if payload["demo_mode"] != "historical":

        raise ValueError(
            "Historical demo designation missing."
        )

    for product in products:

        if len(product["history"]) != 90:

            raise ValueError(
                "Incomplete historical data."
            )

        count = sum(
            entry["count"]
            for entry in product[
                "uncertainty"
            ]["bootstrap"]
        )

        if count != payload["simulation_count"]:

            raise ValueError(
                "Invalid bootstrap count."
            )

    return {
        "products": len(products),
        "private_field_findings": private_fields,
        "demo_size_bytes": DEMO_PATH.stat().st_size,
        "historical_demo": True,
    }


def main():

    print("=" * 65)
    print("DECISIONTWIN AI - RELEASE AUDIT")
    print("=" * 65)

    files = git_files()

    findings = inspect_files(files)

    demo = inspect_demo_data()

    passed = (
        not findings
        and not demo["private_field_findings"]
    )

    report = {
        "files_reviewed": len(files),
        "file_findings": findings,
        "demo_data": demo,
        "passed": passed,
        "limitations": (
            "Pattern-based local audit only. "
            "Manual review and dependency auditing "
            "are still required."
        ),
    }

    output = (
        ROOT / "docs/release/release_audit.json"
    )

    output.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    output.write_text(
        json.dumps(report, indent=4)
    )

    print(json.dumps(report, indent=4))

    print("\nReport:", output)

    if not passed:

        raise SystemExit(
            "Release audit requires review."
        )

    print("\nRelease audit passed.")


if __name__ == "__main__":
    main()
