-- ============================================
-- DECISIONTWIN AI
-- Retail Analytical Data Warehouse
-- ============================================

-- 1. PRODUCT DIMENSION

CREATE TABLE dim_product AS

WITH ranked_products AS (

    SELECT
        product_id,
        product_name,

        ROW_NUMBER() OVER (
            PARTITION BY product_id
            ORDER BY
                (product_name IS NULL),
                invoice_date DESC,
                transaction_id DESC
        ) AS row_number

    FROM fact_transactions

),

product_history AS (

    SELECT
        product_id,
        MIN(transaction_date) AS first_seen,
        MAX(transaction_date) AS last_seen

    FROM fact_transactions
    GROUP BY product_id

)

SELECT
    p.product_id,
    p.product_name,
    h.first_seen,
    h.last_seen

FROM ranked_products p

JOIN product_history h
    ON p.product_id = h.product_id

WHERE p.row_number = 1;


-- 2. CUSTOMER DIMENSION

CREATE TABLE dim_customer AS

SELECT DISTINCT
    customer_id

FROM fact_transactions

WHERE customer_id IS NOT NULL;


-- 3. COUNTRY DIMENSION

CREATE TABLE dim_country AS

SELECT DISTINCT
    country

FROM fact_transactions;


-- 4. CONTINUOUS DATE DIMENSION

CREATE TABLE dim_date AS

WITH calendar AS (

    SELECT
        CAST(
            UNNEST(
                GENERATE_SERIES(
                    MIN(transaction_date),
                    MAX(transaction_date),
                    INTERVAL 1 DAY
                )
            ) AS DATE
        ) AS date_key

    FROM fact_transactions

)

SELECT
    date_key,
    YEAR(date_key) AS year,
    MONTH(date_key) AS month,
    QUARTER(date_key) AS quarter,
    WEEK(date_key) AS week_number,
    DAY(date_key) AS day_of_month,
    DAYNAME(date_key) AS day_name,
    ISODOW(date_key) AS day_of_week,

    CASE
        WHEN ISODOW(date_key) IN (6, 7)
        THEN TRUE
        ELSE FALSE
    END AS is_weekend

FROM calendar;


-- 5. MERCHANDISE SALES VIEW

CREATE VIEW vw_merchandise_sales AS

SELECT *

FROM fact_transactions

WHERE transaction_type = 'merchandise_sale';


-- 6. MERCHANDISE CANCELLATIONS VIEW

CREATE VIEW vw_merchandise_cancellations AS

SELECT *

FROM fact_transactions

WHERE transaction_type = 'merchandise_cancellation';


-- 7. DATA QUALITY REVIEW VIEW

CREATE VIEW vw_review_records AS

SELECT *

FROM fact_transactions

WHERE requires_review = TRUE;


-- 8. DAILY PRODUCT-LEVEL ANALYTICS

CREATE VIEW vw_daily_product_sales AS

WITH daily_aggregation AS (

    SELECT
        CAST(transaction_date AS DATE) AS sales_date,
        product_id,

        COUNT(*) FILTER (
            WHERE transaction_type = 'merchandise_sale'
        ) AS sales_lines,

        SUM(
            CASE
                WHEN transaction_type = 'merchandise_sale'
                THEN quantity
                ELSE 0
            END
        ) AS gross_units_sold,

        SUM(
            CASE
                WHEN transaction_type =
                    'merchandise_cancellation'
                THEN -quantity
                ELSE 0
            END
        ) AS cancelled_units,

        SUM(
            CASE
                WHEN transaction_type = 'merchandise_sale'
                THEN transaction_value
                ELSE 0
            END
        ) AS gross_sales_value,

        SUM(
            CASE
                WHEN transaction_type =
                    'merchandise_cancellation'
                THEN -transaction_value
                ELSE 0
            END
        ) AS cancellation_value,

        SUM(
            CASE
                WHEN transaction_type = 'merchandise_sale'
                AND NOT is_extra_duplicate_occurrence
                THEN quantity
                ELSE 0
            END
        ) AS gross_units_excluding_duplicate_candidates

    FROM fact_transactions

    WHERE transaction_type IN (
        'merchandise_sale',
        'merchandise_cancellation'
    )

    GROUP BY
        CAST(transaction_date AS DATE),
        product_id

)

SELECT
    *,

    gross_units_sold - cancelled_units
        AS net_recorded_units,

    gross_sales_value - cancellation_value
        AS net_recorded_sales_value,

    gross_sales_value /
        NULLIF(gross_units_sold, 0)
        AS weighted_average_selling_price

FROM daily_aggregation;


-- 9. MONTHLY BUSINESS SUMMARY

CREATE VIEW vw_monthly_business_summary AS

SELECT

    CAST(
        DATE_TRUNC('month', sales_date)
        AS DATE
    ) AS sales_month,

    SUM(gross_units_sold) AS gross_units_sold,

    SUM(cancelled_units) AS cancelled_units,

    SUM(net_recorded_units) AS net_recorded_units,

    ROUND(
        SUM(gross_sales_value), 2
    ) AS gross_sales_value,

    ROUND(
        SUM(cancellation_value), 2
    ) AS cancellation_value,

    ROUND(
        SUM(net_recorded_sales_value), 2
    ) AS net_recorded_sales_value

FROM vw_daily_product_sales

GROUP BY sales_month;


-- 10. TRANSACTION QUALITY VIEW

CREATE VIEW vw_transaction_quality AS

SELECT
    transaction_type,

    COUNT(*) AS record_count,

    ROUND(
        COUNT(*) * 100.0 /
        SUM(COUNT(*)) OVER (),
        3
    ) AS percentage

FROM fact_transactions

GROUP BY transaction_type;
