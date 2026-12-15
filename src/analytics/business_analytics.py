from pathlib import Path

import duckdb


ROOT_DIR = Path(__file__).resolve().parents[2]

DATABASE_PATH = (
    ROOT_DIR / "database/decisiontwin.duckdb"
)


QUERIES = {

    "1. BUSINESS KPIs": """
        SELECT
            COUNT(*) AS sales_lines,
            COUNT(DISTINCT invoice_id) AS sales_invoices,
            COUNT(DISTINCT product_id) AS products,
            COUNT(DISTINCT customer_id) AS known_customers,
            SUM(quantity) AS gross_units_sold,
            ROUND(SUM(transaction_value), 2)
                AS gross_sales_gbp

        FROM vw_merchandise_sales
    """,

    "2. TOP 15 PRODUCTS BY SALES VALUE": """
        SELECT
            s.product_id,
            p.product_name,
            SUM(s.quantity) AS units_sold,

            ROUND(
                SUM(s.transaction_value), 2
            ) AS gross_sales_gbp

        FROM vw_merchandise_sales s

        JOIN dim_product p
            ON s.product_id = p.product_id

        GROUP BY
            s.product_id,
            p.product_name

        ORDER BY gross_sales_gbp DESC

        LIMIT 15
    """,

    "3. TOP 10 MARKETS": """
        SELECT
            country,
            COUNT(DISTINCT invoice_id) AS invoices,
            COUNT(DISTINCT customer_id) AS known_customers,
            SUM(quantity) AS units_sold,

            ROUND(
                SUM(transaction_value), 2
            ) AS gross_sales_gbp

        FROM vw_merchandise_sales

        GROUP BY country

        ORDER BY gross_sales_gbp DESC

        LIMIT 10
    """,

    "4. MONTHLY GROWTH ANALYSIS": """
        WITH monthly AS (

            SELECT
                sales_month,
                net_recorded_sales_value,

                LAG(net_recorded_sales_value)
                    OVER (ORDER BY sales_month)
                    AS previous_month_sales

            FROM vw_monthly_business_summary

            WHERE sales_month < DATE '2011-12-01'
        )

        SELECT
            sales_month,
            net_recorded_sales_value,
            previous_month_sales,

            ROUND(
                (
                    net_recorded_sales_value
                    - previous_month_sales
                ) * 100.0
                / NULLIF(previous_month_sales, 0),
                2
            ) AS monthly_growth_pct

        FROM monthly

        ORDER BY sales_month
    """,

    "5. DUPLICATE SENSITIVITY ANALYSIS": """
        WITH comparison AS (

            SELECT
                SUM(transaction_value)
                    AS original_sales,

                SUM(transaction_value) FILTER (
                    WHERE NOT is_extra_duplicate_occurrence
                ) AS deduplicated_sales,

                COUNT(*) FILTER (
                    WHERE is_extra_duplicate_occurrence
                ) AS candidate_duplicate_lines

            FROM vw_merchandise_sales
        )

        SELECT
            ROUND(original_sales, 2)
                AS original_sales_gbp,

            ROUND(deduplicated_sales, 2)
                AS alternative_sales_gbp,

            ROUND(
                original_sales - deduplicated_sales, 2
            ) AS sales_difference_gbp,

            ROUND(
                100.0 *
                (original_sales - deduplicated_sales)
                / NULLIF(original_sales, 0),
                4
            ) AS difference_pct,

            candidate_duplicate_lines

        FROM comparison
    """,

    "6. EXTREME ORDER INVESTIGATION": """
        SELECT
            invoice_id,
            product_id,
            invoice_date,
            customer_id,
            quantity,
            unit_price,
            transaction_value,
            transaction_type

        FROM fact_transactions

        WHERE product_id IN ('23843', '23166')
          AND ABS(quantity) >= 70000

        ORDER BY product_id, invoice_date
    """,

    "7. FORECASTING AND PRICING CANDIDATES": """
        SELECT
            product_id,

            COUNT(*) AS sales_lines,

            COUNT(DISTINCT transaction_date)
                AS observed_sales_days,

            CAST(MIN(transaction_date) AS DATE)
                AS first_sale,

            CAST(MAX(transaction_date) AS DATE)
                AS last_sale,

            SUM(quantity) AS total_units,

            COUNT(DISTINCT unit_price)
                AS observed_price_levels,

            ROUND(MIN(unit_price), 2)
                AS minimum_price,

            ROUND(MAX(unit_price), 2)
                AS maximum_price,

            ROUND(
                SUM(transaction_value)
                / NULLIF(SUM(quantity), 0),
                2
            ) AS weighted_average_price

        FROM vw_merchandise_sales

        WHERE transaction_date < DATE '2011-09-01'

        GROUP BY product_id

        HAVING
            COUNT(DISTINCT transaction_date) >= 180

            AND COUNT(DISTINCT unit_price) >= 3

        ORDER BY total_units DESC

        LIMIT 20
    """,
}


def main():

    if not DATABASE_PATH.exists():
        raise FileNotFoundError(DATABASE_PATH)

    print("=" * 80)
    print("DECISIONTWIN AI - BUSINESS ANALYTICS")
    print("=" * 80)

    # Read-only mode protects our existing warehouse.
    with duckdb.connect(
        str(DATABASE_PATH),
        read_only=True,
    ) as con:

        for title, query in QUERIES.items():

            print("\n" + "=" * 80)
            print(title)
            print("=" * 80)

            result = con.execute(query).df()

            print(result.to_string(index=False))

    print("\n" + "=" * 80)
    print("BUSINESS ANALYTICS COMPLETED")
    print("Warehouse remains unchanged.")
    print("=" * 80)


if __name__ == "__main__":
    main()