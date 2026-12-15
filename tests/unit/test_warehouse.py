from pathlib import Path

import duckdb
import pytest


ROOT_DIR = Path(__file__).resolve().parents[2]

DATABASE_PATH = (
    ROOT_DIR / "database/decisiontwin.duckdb"
)


@pytest.fixture(scope="module")
def connection():

    with duckdb.connect(
        str(DATABASE_PATH),
        read_only=True,
    ) as con:

        yield con


def test_fact_record_count(connection):

    count = connection.execute("""
        SELECT COUNT(*)
        FROM fact_transactions
    """).fetchone()[0]

    assert count == 1_044_848


def test_transaction_ids_unique(connection):

    count, unique_count = connection.execute("""
        SELECT
            COUNT(*),
            COUNT(DISTINCT transaction_id)

        FROM fact_transactions
    """).fetchone()

    assert count == unique_count


def test_valid_merchandise_sales(connection):

    invalid = connection.execute("""
        SELECT COUNT(*)

        FROM vw_merchandise_sales

        WHERE quantity <= 0
           OR unit_price <= 0
           OR is_cancelled
    """).fetchone()[0]

    assert invalid == 0


def test_valid_cancellations(connection):

    invalid = connection.execute("""
        SELECT COUNT(*)

        FROM vw_merchandise_cancellations

        WHERE quantity >= 0
           OR unit_price <= 0
           OR NOT is_cancelled
    """).fetchone()[0]

    assert invalid == 0


@pytest.mark.parametrize(
    "table, key",
    [
        ("dim_product", "product_id"),
        ("dim_customer", "customer_id"),
        ("dim_country", "country"),
        ("dim_date", "date_key"),
    ],
)
def test_dimension_keys_unique(connection, table, key):

    count, unique_count = connection.execute(
        f"""
        SELECT
            COUNT(*),
            COUNT(DISTINCT {key})
        FROM {table}
        """
    ).fetchone()

    assert count == unique_count


def test_transaction_classification(connection):

    classified = connection.execute("""
        SELECT SUM(record_count)
        FROM vw_transaction_quality
    """).fetchone()[0]

    assert classified == 1_044_848


def test_daily_sales_reconciliation(connection):

    gross, cancelled, net = connection.execute("""
        SELECT
            SUM(gross_units_sold),
            SUM(cancelled_units),
            SUM(net_recorded_units)

        FROM vw_daily_product_sales
    """).fetchone()

    assert gross - cancelled == net


def test_date_coverage(connection):

    count, expected_days = connection.execute("""
        SELECT
            COUNT(*),

            DATE_DIFF(
                'day',
                MIN(date_key),
                MAX(date_key)
            ) + 1

        FROM dim_date
    """).fetchone()

    assert count == expected_days
    assert count == 739
