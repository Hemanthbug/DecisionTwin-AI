from pathlib import Path

import duckdb


ROOT_DIR = Path(__file__).resolve().parents[2]

SILVER_PATH = (
    ROOT_DIR
    / "data/interim/retail_transactions.parquet"
)

DATABASE_PATH = (
    ROOT_DIR
    / "database/decisiontwin.duckdb"
)

SCHEMA_PATH = (
    ROOT_DIR
    / "database/schema.sql"
)

EXPECTED_RECORDS = 1_044_848


def validate_inputs():

    for path in [SILVER_PATH, SCHEMA_PATH]:

        if not path.exists():
            raise FileNotFoundError(path)

    if DATABASE_PATH.exists():

        raise FileExistsError(
            "DecisionTwin warehouse already exists. "
            "Existing databases will not be overwritten."
        )


def validate_warehouse(con):

    print("\n[4/5] Validating warehouse integrity...")

    checks = {

        "fact_records": """
            SELECT COUNT(*)
            FROM fact_transactions
        """,

        "unique_transaction_ids": """
            SELECT COUNT(DISTINCT transaction_id)
            FROM fact_transactions
        """,

        "merchandise_sales": """
            SELECT COUNT(*)
            FROM vw_merchandise_sales
        """,

        "merchandise_cancellations": """
            SELECT COUNT(*)
            FROM vw_merchandise_cancellations
        """,

        "unmatched_products": """
            SELECT COUNT(*)
            FROM fact_transactions f
            LEFT JOIN dim_product p
                ON f.product_id = p.product_id
            WHERE p.product_id IS NULL
        """,

        "unmatched_customers": """
            SELECT COUNT(*)
            FROM fact_transactions f
            LEFT JOIN dim_customer c
                ON f.customer_id = c.customer_id
            WHERE f.customer_id IS NOT NULL
            AND c.customer_id IS NULL
        """,

        "unmatched_dates": """
            SELECT COUNT(*)
            FROM fact_transactions f
            LEFT JOIN dim_date d
                ON CAST(f.transaction_date AS DATE)
                = d.date_key
            WHERE d.date_key IS NULL
        """,

        "unmatched_countries": """
            SELECT COUNT(*)
            FROM fact_transactions f
            LEFT JOIN dim_country c
                ON f.country = c.country
            WHERE c.country IS NULL
        """,

        "invalid_sales": """
            SELECT COUNT(*)
            FROM vw_merchandise_sales
            WHERE quantity <= 0
               OR unit_price <= 0
               OR is_cancelled = TRUE
        """,

    }

    results = {}

    for name, query in checks.items():

        value = con.execute(query).fetchone()[0]

        results[name] = value

        print(f"{name}: {value:,}")

    expected = {

        "fact_records": EXPECTED_RECORDS,

        "unique_transaction_ids": EXPECTED_RECORDS,

        "merchandise_sales": 1_014_945,

        "merchandise_cancellations": 17_973,

        "unmatched_products": 0,

        "unmatched_customers": 0,

        "unmatched_dates": 0,

        "unmatched_countries": 0,

        "invalid_sales": 0,

    }

    for name, expected_value in expected.items():

        if results[name] != expected_value:

            raise ValueError(
                f"Validation failed: {name}. "
                f"Expected {expected_value}, "
                f"received {results[name]}"
            )

    print("\nAll warehouse validation checks passed.")


def display_summary(con):

    print("\n" + "=" * 70)
    print("WAREHOUSE SUMMARY")
    print("=" * 70)

    tables = [
        "fact_transactions",
        "dim_product",
        "dim_customer",
        "dim_date",
        "dim_country",
    ]

    for table in tables:

        count = con.execute(
            f"SELECT COUNT(*) FROM {table}"
        ).fetchone()[0]

        print(f"{table:<30} {count:>12,}")

    print("\nTransaction classification:")

    print(
        con.execute("""
            SELECT *
            FROM vw_transaction_quality
            ORDER BY record_count DESC
        """).df().to_string(index=False)
    )

    print("\nMonthly business summary:")

    print(
        con.execute("""
            SELECT *
            FROM vw_monthly_business_summary
            ORDER BY sales_month
        """).df().to_string(index=False)
    )


def main():

    print("=" * 70)
    print("DECISIONTWIN AI - SQL WAREHOUSE BUILDER")
    print("=" * 70)

    print("\n[1/5] Validating input files...")

    validate_inputs()

    con = duckdb.connect(str(DATABASE_PATH))

    try:

        con.execute("BEGIN TRANSACTION")

        print("\n[2/5] Creating transaction fact table...")

        con.execute("""
            CREATE TABLE fact_transactions AS

            SELECT *

            FROM read_parquet(?)
        """, [str(SILVER_PATH)])

        print("\n[3/5] Creating dimensions and views...")

        schema_sql = SCHEMA_PATH.read_text(
            encoding="utf-8"
        )

        con.execute(schema_sql)

        validate_warehouse(con)

        con.execute("COMMIT")

        print("\n[5/5] Generating warehouse summary...")

        display_summary(con)

    except Exception:

        try:
            con.execute("ROLLBACK")
        except duckdb.Error:
            pass

        raise

    finally:

        con.close()

    print("\nDatabase created successfully.")
    print(f"Database path: {DATABASE_PATH}")

    print("\nOriginal dataset remains unchanged.")


if __name__ == "__main__":
    main()
