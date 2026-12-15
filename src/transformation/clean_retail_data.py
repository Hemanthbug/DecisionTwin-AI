from pathlib import Path
import json

import numpy as np
import pandas as pd


ROOT_DIR = Path(__file__).resolve().parents[2]

RAW_PATH = (
    ROOT_DIR / "data/raw/online_retail_II.xlsx"
)

INTERIM_DIR = ROOT_DIR / "data/interim"

REPORT_DIR = ROOT_DIR / "docs/data-quality"

SILVER_PATH = INTERIM_DIR / "retail_transactions.parquet"

OVERLAP_PATH = INTERIM_DIR / "overlap_excluded.parquet"

REPORT_PATH = REPORT_DIR / "etl_summary.json"


EXPECTED_COLUMNS = [
    "Invoice",
    "StockCode",
    "Description",
    "Quantity",
    "InvoiceDate",
    "Price",
    "Customer ID",
    "Country",
]


COLUMN_MAPPING = {
    "Invoice": "invoice_id",
    "StockCode": "product_id",
    "Description": "product_name",
    "Quantity": "quantity",
    "InvoiceDate": "invoice_date",
    "Price": "unit_price",
    "Customer ID": "customer_id",
    "Country": "country",
}


NON_MERCHANDISE_CODES = {
    "POST",
    "DOT",
    "M",
    "C2",
    "D",
    "S",
    "BANK CHARGES",
    "ADJUST",
    "AMAZONFEE",
    "B",
    "CRUK",
    "TEST001",
}


def load_sheet(workbook, sheet_name):
    """Load source records and preserve their provenance."""

    df = pd.read_excel(
        workbook,
        sheet_name=sheet_name,
        dtype={
            "Invoice": "string",
            "StockCode": "string",
            "Customer ID": "string",
        },
    )

    if set(df.columns) != set(EXPECTED_COLUMNS):
        raise ValueError(
            f"Unexpected schema in {sheet_name}: "
            f"{df.columns.tolist()}"
        )

    df = df[EXPECTED_COLUMNS].copy()

    df["source_sheet"] = sheet_name

    # Excel row 1 contains the column headers.
    df["source_row"] = np.arange(2, len(df) + 2)

    return df


def load_dataset():
    """Load the original workbook without modifying it."""

    if not RAW_PATH.exists():
        raise FileNotFoundError(RAW_PATH)

    print("\n[1/6] Loading Excel workbook...")

    with pd.ExcelFile(RAW_PATH) as workbook:

        df1 = load_sheet(
            workbook, "Year 2009-2010"
        )

        df2 = load_sheet(
            workbook, "Year 2010-2011"
        )

    print(f"First sheet:  {len(df1):,}")
    print(f"Second sheet: {len(df2):,}")

    return df1, df2


def reconcile_overlap(df1, df2):
    """Remove overlap only after exact multiset validation."""

    print("\n[2/6] Reconciling overlapping records...")

    overlap_start = max(
        df1["InvoiceDate"].min(),
        df2["InvoiceDate"].min(),
    )

    overlap_end = min(
        df1["InvoiceDate"].max(),
        df2["InvoiceDate"].max(),
    )

    mask1 = df1["InvoiceDate"].between(
        overlap_start, overlap_end
    )

    mask2 = df2["InvoiceDate"].between(
        overlap_start, overlap_end
    )

    overlap1 = df1.loc[mask1].copy()
    overlap2 = df2.loc[mask2].copy()

    counts1 = (
        overlap1.groupby(
            EXPECTED_COLUMNS, dropna=False
        )
        .size()
        .reset_index(name="count1")
    )

    counts2 = (
        overlap2.groupby(
            EXPECTED_COLUMNS, dropna=False
        )
        .size()
        .reset_index(name="count2")
    )

    comparison = counts1.merge(
        counts2,
        on=EXPECTED_COLUMNS,
        how="outer",
        validate="one_to_one",
    )

    same_counts = (
        comparison["count1"].fillna(0)
        == comparison["count2"].fillna(0)
    )

    if not same_counts.all():
        raise ValueError(
            "Overlapping records are not identical. "
            "Manual reconciliation is required."
        )

    # Preserve a separate copy of excluded occurrences.
    excluded = overlap1.copy()

    excluded["exclusion_reason"] = (
        "confirmed_cross_sheet_overlap"
    )

    # Retain the overlapping period from the second sheet.
    combined = pd.concat(
        [df1.loc[~mask1], df2],
        ignore_index=True,
    )

    expected_rows = len(df1) + len(df2) - len(excluded)

    if len(combined) != expected_rows:
        raise ValueError("Row reconciliation failed.")

    print(f"Overlap removed: {len(excluded):,}")
    print(f"Remaining rows:  {len(combined):,}")

    return combined, excluded


def standardize_data(df):
    """Standardize identifiers, schema and data types."""

    print("\n[3/6] Standardizing data...")

    # Identify duplicates before normalizing the values.
    df["is_duplicate_candidate"] = df.duplicated(
        subset=EXPECTED_COLUMNS,
        keep=False,
    )

    df["is_extra_duplicate_occurrence"] = df.duplicated(
        subset=EXPECTED_COLUMNS,
        keep="first",
    )

    df = df.rename(columns=COLUMN_MAPPING)

    for column in [
        "invoice_id",
        "product_id",
        "product_name",
        "customer_id",
        "country",
    ]:
        df[column] = (
            df[column]
            .astype("string")
            .str.strip()
            .replace("", pd.NA)
        )

    df["invoice_id"] = df["invoice_id"].str.upper()
    df["product_id"] = df["product_id"].str.upper()

    df["customer_id"] = (
        df["customer_id"]
        .str.replace(r"\.0$", "", regex=True)
    )

    df["invoice_date"] = pd.to_datetime(
        df["invoice_date"],
        errors="raise",
    )

    df["quantity"] = pd.to_numeric(
        df["quantity"], errors="raise"
    ).astype("int64")

    df["unit_price"] = pd.to_numeric(
        df["unit_price"], errors="raise"
    ).astype("float64")

    df["transaction_id"] = (
        df["source_sheet"].astype("string")
        + ":"
        + df["source_row"].astype("string")
    )

    df["transaction_date"] = (
        df["invoice_date"].dt.normalize()
    )

    df["currency"] = "GBP"

    df["transaction_value"] = (
        df["quantity"] * df["unit_price"]
    )

    return df


def classify_transactions(df):
    """Classify transactions using explicit business rules."""

    print("\n[4/6] Classifying transactions...")

    df["is_cancelled"] = (
        df["invoice_id"]
        .str.startswith("C", na=False)
    )

    df["is_missing_customer"] = (
        df["customer_id"].isna()
    )

    df["is_missing_description"] = (
        df["product_name"].isna()
    )

    df["is_negative_quantity"] = df["quantity"] < 0
    df["is_negative_price"] = df["unit_price"] < 0
    df["is_zero_price"] = df["unit_price"] == 0

    df["is_non_merchandise"] = (
        df["product_id"].isin(
            NON_MERCHANDISE_CODES
        )
    )

    # Conservative initial merchandise definition.
    df["is_merchandise_candidate"] = (
        df["product_id"]
        .str.match(r"^\d", na=False)
        & ~df["is_non_merchandise"]
    )

    conditions = [
        df["is_negative_price"],

        df["is_non_merchandise"],

        df["is_zero_price"],

        ~df["is_merchandise_candidate"],

        df["is_cancelled"]
        & (df["quantity"] >= 0),

        df["is_cancelled"]
        & df["is_negative_quantity"],

        df["is_negative_quantity"],

        (df["quantity"] > 0)
        & (df["unit_price"] > 0),
    ]

    categories = [
        "financial_adjustment",
        "non_merchandise_candidate",
        "zero_price_transaction",
        "unclassified_product_code",
        "cancellation_anomaly",
        "merchandise_cancellation",
        "negative_quantity_adjustment",
        "merchandise_sale",
    ]

    df["transaction_type"] = np.select(
        [
            condition.to_numpy(
                dtype=bool,
                na_value=False,
            )
            for condition in conditions
        ],
        categories,
        default="requires_review",
    )

    # Initial review threshold, not a deletion rule.
    df["is_extreme_quantity"] = (
        df["quantity"].abs() >= 1000
    )

    df["requires_review"] = (
        df["is_duplicate_candidate"]
        | df["is_extreme_quantity"]
        | df["is_missing_description"]
        | df["transaction_type"].isin([
            "unclassified_product_code",
            "cancellation_anomaly",
            "negative_quantity_adjustment",
            "requires_review",
        ])
    )

    return df


def validate_data(df, expected_rows):
    """Enforce structural integrity of the Silver dataset."""

    print("\n[5/6] Validating transformed data...")

    required_columns = [
        "transaction_id",
        "invoice_id",
        "product_id",
        "invoice_date",
        "quantity",
        "unit_price",
        "country",
        "transaction_type",
    ]

    missing = df[required_columns].isna().sum()

    if missing.any():
        raise ValueError(
            f"Required columns contain NULLs:\n{missing}"
        )

    if len(df) != expected_rows:
        raise ValueError("Unexpected row count.")

    if not df["transaction_id"].is_unique:
        raise ValueError("Transaction IDs are not unique.")

    if not np.isfinite(df["unit_price"]).all():
        raise ValueError("Invalid unit prices detected.")

    sales = df[
        df["transaction_type"] == "merchandise_sale"
    ]

    if (sales["quantity"] <= 0).any():
        raise ValueError("Invalid merchandise quantity.")

    if (sales["unit_price"] <= 0).any():
        raise ValueError("Invalid merchandise price.")

    if sales["is_cancelled"].any():
        raise ValueError("Cancelled invoices found in sales.")

    print("All structural validation checks passed.")


def save_outputs(df, excluded, original_count):
    """Save Parquet files and an auditable ETL report."""

    print("\n[6/6] Saving processed outputs...")

    INTERIM_DIR.mkdir(parents=True, exist_ok=True)
    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    df.to_parquet(
        SILVER_PATH,
        index=False,
        compression="snappy",
    )

    excluded.to_parquet(
        OVERLAP_PATH,
        index=False,
        compression="snappy",
    )

    transaction_counts = {
        str(key): int(value)
        for key, value in (
            df["transaction_type"]
            .value_counts()
            .items()
        )
    }

    report = {
        "original_records": int(original_count),

        "cross_sheet_overlap_removed": int(
            len(excluded)
        ),

        "silver_records": int(len(df)),

        "duplicate_candidate_records": int(
            df["is_duplicate_candidate"].sum()
        ),

        "extra_duplicate_occurrences": int(
            df["is_extra_duplicate_occurrence"].sum()
        ),

        "missing_customer_ids": int(
            df["is_missing_customer"].sum()
        ),

        "missing_descriptions": int(
            df["is_missing_description"].sum()
        ),

        "extreme_quantity_records": int(
            df["is_extreme_quantity"].sum()
        ),

        "review_records": int(
            df["requires_review"].sum()
        ),

        "unique_stock_codes": int(
            df["product_id"].nunique()
        ),

        "date_start": str(
            df["invoice_date"].min()
        ),

        "date_end": str(
            df["invoice_date"].max()
        ),

        "transaction_type_counts": transaction_counts,
    }

    with REPORT_PATH.open("w", encoding="utf-8") as file:
        json.dump(report, file, indent=4)

    print("\n" + "=" * 70)
    print("FINAL ETL SUMMARY")
    print("=" * 70)

    print(json.dumps(report, indent=4))

    print("\nSilver dataset:", SILVER_PATH)
    print("Excluded overlap:", OVERLAP_PATH)
    print("ETL report:", REPORT_PATH)

    print("\nOriginal workbook remains unchanged.")


def main():

    print("=" * 70)
    print("DECISIONTWIN AI - RETAIL ETL PIPELINE")
    print("=" * 70)

    df1, df2 = load_dataset()

    original_count = len(df1) + len(df2)

    df, excluded = reconcile_overlap(df1, df2)

    del df1, df2

    df = standardize_data(df)

    df = classify_transactions(df)

    validate_data(
        df,
        expected_rows=original_count - len(excluded),
    )

    save_outputs(df, excluded, original_count)

    print("\nETL pipeline completed successfully.")


if __name__ == "__main__":
    main()