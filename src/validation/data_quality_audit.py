from pathlib import Path

import pandas as pd


ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_PATH = ROOT_DIR / "data" / "raw" / "online_retail_II.xlsx"


def load_data():

    with pd.ExcelFile(DATA_PATH) as workbook:

        sheets = workbook.sheet_names

        df1 = pd.read_excel(
            workbook,
            sheet_name=sheets[0],
            dtype={
                "Invoice": "string",
                "StockCode": "string",
                "Customer ID": "string",
            },
        )

        df2 = pd.read_excel(
            workbook,
            sheet_name=sheets[1],
            dtype={
                "Invoice": "string",
                "StockCode": "string",
                "Customer ID": "string",
            },
        )

    return df1, df2


def investigate_overlap(df1, df2):

    print("\n" + "=" * 70)
    print("1. CROSS-SHEET OVERLAP ANALYSIS")
    print("=" * 70)

    overlap_start = max(
        df1["InvoiceDate"].min(),
        df2["InvoiceDate"].min(),
    )

    overlap_end = min(
        df1["InvoiceDate"].max(),
        df2["InvoiceDate"].max(),
    )

    print("\nOverlap start:", overlap_start)
    print("Overlap end:", overlap_end)

    if overlap_start > overlap_end:
        print("No overlapping dates.")
        return

    overlap1 = df1[
        df1["InvoiceDate"].between(
            overlap_start, overlap_end
        )
    ]

    overlap2 = df2[
        df2["InvoiceDate"].between(
            overlap_start, overlap_end
        )
    ]

    print("\nOverlapping rows in first sheet:")
    print(f"{len(overlap1):,}")

    print("\nOverlapping rows in second sheet:")
    print(f"{len(overlap2):,}")

    # Identify shared invoices
    common_invoices = set(
        overlap1["Invoice"]
    ).intersection(
        overlap2["Invoice"]
    )

    print("\nShared invoice identifiers:")
    print(f"{len(common_invoices):,}")

    # Compare exact records while preserving multiplicity
    columns = df1.columns.tolist()

    counts1 = (
        overlap1.groupby(columns, dropna=False)
        .size()
        .reset_index(name="count_sheet1")
    )

    counts2 = (
        overlap2.groupby(columns, dropna=False)
        .size()
        .reset_index(name="count_sheet2")
    )

    shared_rows = counts1.merge(
        counts2,
        on=columns,
        how="inner",
    )

    matched_count = shared_rows[
        ["count_sheet1", "count_sheet2"]
    ].min(axis=1).sum()

    print("\nDistinct matching record patterns:")
    print(f"{len(shared_rows):,}")

    print("\nExact matched row occurrences:")
    print(f"{matched_count:,}")


def investigate_transactions(df, sheet_name):

    print("\n" + "=" * 70)
    print(f"TRANSACTION AUDIT: {sheet_name}")
    print("=" * 70)

    cancelled = (
        df["Invoice"]
        .str.upper()
        .str.startswith("C", na=False)
    )

    negative_quantity = df["Quantity"] < 0
    negative_price = df["Price"] < 0
    zero_price = df["Price"] == 0

    print("\nCancellation-marked rows:")
    print(f"{cancelled.sum():,}")

    print("\nCancellation rows with negative quantities:")
    print(f"{(cancelled & negative_quantity).sum():,}")

    print("\nCancellation rows with non-negative quantities:")
    print(f"{(cancelled & ~negative_quantity).sum():,}")

    print("\nNegative quantities without cancellation prefix:")
    print(f"{(negative_quantity & ~cancelled).sum():,}")

    print("\nNegative-price records:")

    print(
        df.loc[
            negative_price,
            ["StockCode", "Description", "Quantity", "Price"],
        ].to_string(index=False)
    )

    print("\nMost frequent zero-price product codes:")

    print(
        df.loc[zero_price, "StockCode"]
        .value_counts()
        .head(15)
    )

    print("\nLargest positive quantity records:")

    print(
        df.nlargest(10, "Quantity")[
            ["StockCode", "Description", "Quantity", "Price"]
        ].to_string(index=False)
    )

    print("\nLargest negative quantity records:")

    print(
        df.nsmallest(10, "Quantity")[
            ["StockCode", "Description", "Quantity", "Price"]
        ].to_string(index=False)
    )


def investigate_product_codes(df1, df2):

    print("\n" + "=" * 70)
    print("4. PRODUCT CODE ANALYSIS")
    print("=" * 70)

    codes = pd.concat(
        [df1["StockCode"], df2["StockCode"]],
        ignore_index=True,
    )

    print("\nUnique product codes across both sheets:")
    print(f"{codes.nunique():,}")

    # Identify candidates for non-merchandise transactions
    non_numeric_prefix = ~codes.str.match(
        r"^\d", na=False
    )

    print("\nCodes beginning with non-numeric characters:")

    print(
        codes[non_numeric_prefix]
        .value_counts()
        .head(30)
    )


def main():

    print("=" * 70)
    print("DECISIONTWIN AI - DATA QUALITY AUDIT")
    print("=" * 70)

    df1, df2 = load_data()

    investigate_overlap(df1, df2)

    investigate_transactions(
        df1, "Year 2009-2010"
    )

    investigate_transactions(
        df2, "Year 2010-2011"
    )

    investigate_product_codes(df1, df2)

    print("\n" + "=" * 70)
    print("DATA QUALITY AUDIT COMPLETED")
    print("No source records were modified.")
    print("=" * 70)


if __name__ == "__main__":
    main()
