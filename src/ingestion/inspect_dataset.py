from pathlib import Path

import pandas as pd


# Project configuration
ROOT_DIR = Path(__file__).resolve().parents[2]

DATA_PATH = (
    ROOT_DIR
    / "data"
    / "raw"
    / "online_retail_II.xlsx"
)


def inspect_dataset():
    """Inspect the original retail dataset without modifying it."""

    if not DATA_PATH.exists():
        raise FileNotFoundError(
            f"Dataset not found: {DATA_PATH}"
        )

    print("=" * 70)
    print("DECISIONTWIN AI - DATASET INSPECTION")
    print("=" * 70)

    print(f"\nDataset: {DATA_PATH.name}")
    print(
        f"File size: "
        f"{DATA_PATH.stat().st_size / (1024 ** 2):.2f} MB"
    )

    total_records = 0

    with pd.ExcelFile(DATA_PATH) as workbook:

        print("\nAvailable Excel sheets:")
        print(workbook.sheet_names)

        for sheet_name in workbook.sheet_names:

            print("\n" + "=" * 70)
            print(f"SHEET: {sheet_name}")
            print("=" * 70)

            df = pd.read_excel(
                workbook,
                sheet_name=sheet_name
            )

            total_records += len(df)

            # 1. Dataset dimensions
            print("\nDataset shape:")
            print(f"Rows: {df.shape[0]:,}")
            print(f"Columns: {df.shape[1]}")

            # 2. Column names
            print("\nColumn names:")
            print(df.columns.tolist())

            # 3. Data types
            print("\nData types:")
            print(df.dtypes)

            # 4. Missing values
            print("\nMissing value analysis:")

            missing_report = pd.DataFrame({
                "missing_count": df.isna().sum(),
                "missing_percentage": (
                    df.isna().mean() * 100
                ).round(2)
            })

            print(missing_report)

            # 5. Duplicate records
            print("\nExact duplicate rows:")
            print(f"{df.duplicated().sum():,}")

            # 6. Unique values
            print("\nUnique values per column:")
            print(df.nunique())

            # 7. Statistical summary
            print("\nNumerical statistics:")
            print(df.describe())

            # 8. Date range
            if "InvoiceDate" in df.columns:
                print("\nTransaction period:")
                print("Start:", df["InvoiceDate"].min())
                print("End:", df["InvoiceDate"].max())

            # 9. Quantity validation
            if "Quantity" in df.columns:
                print("\nQuantity analysis:")
                print(
                    "Negative quantities:",
                    (df["Quantity"] < 0).sum()
                )
                print(
                    "Zero quantities:",
                    (df["Quantity"] == 0).sum()
                )

            # 10. Price validation
            if "Price" in df.columns:
                print("\nPrice analysis:")
                print(
                    "Negative prices:",
                    (df["Price"] < 0).sum()
                )
                print(
                    "Zero prices:",
                    (df["Price"] == 0).sum()
                )

            # 11. Cancelled invoices
            if "Invoice" in df.columns:
                cancelled = (
                    df["Invoice"]
                    .astype("string")
                    .str.upper()
                    .str.startswith("C", na=False)
                )

                print("\nCancelled invoice rows:")
                print(f"{cancelled.sum():,}")

            # 12. Memory usage
            memory_mb = (
                df.memory_usage(deep=True).sum()
                / (1024 ** 2)
            )

            print(
                f"\nDataFrame memory usage: "
                f"{memory_mb:.2f} MB"
            )

            del df

    print("\n" + "=" * 70)
    print("FINAL DATASET SUMMARY")
    print("=" * 70)

    print(f"Total records: {total_records:,}")
    print("Dataset inspection completed successfully.")
    print("Original dataset remains unchanged.")


if __name__ == "__main__":
    inspect_dataset()
