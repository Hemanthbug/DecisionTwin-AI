from pathlib import Path
import json

import numpy as np
import pandas as pd


ROOT_DIR = Path(__file__).resolve().parents[2]

INPUT_PATH = (
    ROOT_DIR / "data/processed/daily_product_panel.parquet"
)

OUTPUT_PATH = (
    ROOT_DIR / "data/processed/forecast_features.parquet"
)

REPORT_PATH = (
    ROOT_DIR / "docs/features/feature_summary.json"
)


TRAIN_END = pd.Timestamp("2011-08-31")
VALIDATION_END = pd.Timestamp("2011-10-31")
TEST_END = pd.Timestamp("2011-11-30")

HORIZON = 7

TARGET = "target_sales_next_7_days"

LAGS = [1, 7, 14, 28]

WINDOWS = [7, 14, 28]


FEATURE_COLUMNS = [

    # Product identity
    "product_id",

    # Historical sales
    "sales_lag_1",
    "sales_lag_7",
    "sales_lag_14",
    "sales_lag_28",

    # Rolling statistics
    "sales_rolling_mean_7",
    "sales_rolling_mean_14",
    "sales_rolling_mean_28",

    "sales_rolling_std_7",
    "sales_rolling_std_28",

    "sales_rolling_min_7",
    "sales_rolling_max_7",

    # Sales activity
    "sales_activity_rate_7",
    "sales_activity_rate_28",

    # Cancellation history
    "cancellations_rolling_mean_7",
    "cancellations_rolling_mean_28",

    # Historical pricing
    "last_observed_price",
    "price_rolling_mean_7",
    "price_rolling_mean_28",
    "days_since_last_price",

    # Calendar
    "day_of_week",
    "day_of_month",
    "month",
    "quarter",
    "is_weekend",
    "is_november",
    "day_of_week_sin",
    "day_of_week_cos",
    "month_sin",
    "month_cos",
]


def load_data():

    if not INPUT_PATH.exists():
        raise FileNotFoundError(INPUT_PATH)

    df = pd.read_parquet(INPUT_PATH)

    df["sales_date"] = pd.to_datetime(
        df["sales_date"]
    )

    df = df.sort_values(
        ["product_id", "sales_date"]
    ).reset_index(drop=True)

    print(f"Input records: {len(df):,}")

    print(
        f"Products: {df['product_id'].nunique()}"
    )

    return df


def engineer_product_features(group):
    """Create historical features for one product."""

    group = group.sort_values(
        "sales_date"
    ).copy()

    dates = group["sales_date"]

    gaps = dates.diff().dropna()

    if not (gaps == pd.Timedelta(days=1)).all():
        raise ValueError(
            "Product contains calendar gaps."
        )

    sales = group["gross_units_sold"]

    cancellations = group["cancelled_units"]

    price = group["weighted_average_selling_price"]

    # -----------------------------------------
    # 1. Lag features
    # -----------------------------------------

    for lag in LAGS:

        group[f"sales_lag_{lag}"] = (
            sales.shift(lag)
        )

    # All rolling features exclude the
    # current forecast-start day.

    historical_sales = sales.shift(1)

    # -----------------------------------------
    # 2. Rolling averages
    # -----------------------------------------

    for window in WINDOWS:

        group[f"sales_rolling_mean_{window}"] = (
            historical_sales
            .rolling(window)
            .mean()
        )

    # -----------------------------------------
    # 3. Rolling variability
    # -----------------------------------------

    for window in [7, 28]:

        group[f"sales_rolling_std_{window}"] = (
            historical_sales
            .rolling(window)
            .std(ddof=0)
        )

    group["sales_rolling_min_7"] = (
        historical_sales
        .rolling(7)
        .min()
    )

    group["sales_rolling_max_7"] = (
        historical_sales
        .rolling(7)
        .max()
    )

    # -----------------------------------------
    # 4. Sales activity
    # -----------------------------------------

    recorded_activity = (
        sales.gt(0)
        .astype(float)
        .shift(1)
    )

    for window in [7, 28]:

        group[f"sales_activity_rate_{window}"] = (
            recorded_activity
            .rolling(window)
            .mean()
        )

    # -----------------------------------------
    # 5. Historical cancellations
    # -----------------------------------------

    for window in [7, 28]:

        group[
            f"cancellations_rolling_mean_{window}"
        ] = (
            cancellations
            .shift(1)
            .rolling(window)
            .mean()
        )

    # -----------------------------------------
    # 6. Historical pricing
    # -----------------------------------------

    # Forward-fill using past observations only.
    # Shift by one day to exclude current price.

    historical_price = (
        price.ffill().shift(1)
    )

    group["last_observed_price"] = (
        historical_price
    )

    for window in [7, 28]:

        group[f"price_rolling_mean_{window}"] = (
            historical_price
            .rolling(window)
            .mean()
        )

    last_price_date = (
        dates.where(price.notna())
        .ffill()
        .shift(1)
    )

    group["days_since_last_price"] = (
        dates - last_price_date
    ).dt.days

    # -----------------------------------------
    # 7. Calendar features
    # -----------------------------------------

    group["day_of_week"] = dates.dt.dayofweek

    group["day_of_month"] = dates.dt.day

    group["month"] = dates.dt.month

    group["quarter"] = dates.dt.quarter

    group["is_weekend"] = (
        dates.dt.dayofweek >= 5
    ).astype(int)

    group["is_november"] = (
        dates.dt.month == 11
    ).astype(int)

    # Cyclical encoding
    group["day_of_week_sin"] = np.sin(
        2 * np.pi * group["day_of_week"] / 7
    )

    group["day_of_week_cos"] = np.cos(
        2 * np.pi * group["day_of_week"] / 7
    )

    group["month_sin"] = np.sin(
        2 * np.pi * (group["month"] - 1) / 12
    )

    group["month_cos"] = np.cos(
        2 * np.pi * (group["month"] - 1) / 12
    )

    # -----------------------------------------
    # 8. Forward-looking target
    # -----------------------------------------

    # Sum sales from forecast day t through t+6.
    # This column is a label, never an input.

    group[TARGET] = (
        sales.rolling(HORIZON)
        .sum()
        .shift(-(HORIZON - 1))
    )

    group["target_end_date"] = (
        dates + pd.Timedelta(days=HORIZON - 1)
    )

    return group


def build_features(df):

    print("\n[2/6] Engineering product features...")

    if df.duplicated(
        ["product_id", "sales_date"]
    ).any():
        raise ValueError(
            "Duplicate product-day observations."
        )

    groups = []

    for product_id, group in df.groupby(
        "product_id", sort=False
    ):

        engineered = engineer_product_features(
            group
        )

        groups.append(engineered)

    result = pd.concat(
        groups,
        ignore_index=True,
    )

    print(
        f"Engineered records: {len(result):,}"
    )

    return result


def enforce_split_boundaries(df):
    """Ensure complete targets stay inside their split."""

    print("\n[3/6] Enforcing forecast boundaries...")

    train_mask = (
        (df["sales_date"] <= TRAIN_END)
        & (df["target_end_date"] <= TRAIN_END)
    )

    validation_mask = (
        (df["sales_date"] > TRAIN_END)
        & (df["target_end_date"] <= VALIDATION_END)
    )

    test_mask = (
        (df["sales_date"] > VALIDATION_END)
        & (df["target_end_date"] <= TEST_END)
    )

    df = df.copy()

    df["split"] = np.select(
        [
            train_mask,
            validation_mask,
            test_mask,
        ],
        [
            "train",
            "validation",
            "test",
        ],
        default="excluded",
    )

    excluded_count = (
        df["split"] == "excluded"
    ).sum()

    print(
        f"Excluded boundary records: "
        f"{excluded_count:,}"
    )

    return df.loc[
        df["split"] != "excluded"
    ].copy()


def prepare_model_dataset(df):

    print("\n[4/6] Preparing model dataset...")

    before = len(df)

    df = df.dropna(
        subset=FEATURE_COLUMNS + [TARGET]
    ).copy()

    df[TARGET] = df[TARGET].astype("int64")

    # Keep an explicit list of safe model inputs.
    # Do not export current-day actual sales,
    # cancellations or realized selling prices.

    output_columns = [

        "sales_date",
        "target_end_date",
        "split",

        *FEATURE_COLUMNS,

        TARGET,
    ]

    df = df[output_columns]

    df = df.sort_values(
        ["product_id", "sales_date"]
    ).reset_index(drop=True)

    print(
        f"Warm-up or missing-feature rows removed: "
        f"{before - len(df):,}"
    )

    print(f"Model-ready records: {len(df):,}")

    return df


def validate_features(df):

    print("\n[5/6] Validating model features...")

    if df.empty:
        raise ValueError("Feature dataset is empty.")

    if df.duplicated(
        ["product_id", "sales_date"]
    ).any():

        raise ValueError(
            "Duplicate feature records."
        )

    if df[FEATURE_COLUMNS].isna().any().any():

        raise ValueError(
            "Missing values in model features."
        )

    numeric_features = [
        col for col in FEATURE_COLUMNS
        if col != "product_id"
    ]

    if not np.isfinite(
        df[numeric_features].to_numpy(
            dtype=float
        )
    ).all():

        raise ValueError(
            "Non-finite numerical features."
        )

    if (df[TARGET] < 0).any():

        raise ValueError(
            "Negative forecast targets."
        )

    if (
        df["last_observed_price"] <= 0
    ).any():

        raise ValueError(
            "Invalid historical price."
        )

    if (
        df["days_since_last_price"] < 1
    ).any():

        raise ValueError(
            "Current or future price leakage."
        )

    if set(df["split"].unique()) != {
        "train", "validation", "test"
    }:

        raise ValueError(
            "Missing dataset partitions."
        )

    for split, end_date in [
        ("train", TRAIN_END),
        ("validation", VALIDATION_END),
        ("test", TEST_END),
    ]:

        subset = df.loc[df["split"] == split]

        if (
            subset["target_end_date"] > end_date
        ).any():

            raise ValueError(
                f"Target leakage across {split} boundary."
            )

    if not (
        df["target_end_date"]
        - df["sales_date"]
        == pd.Timedelta(days=HORIZON - 1)
    ).all():

        raise ValueError(
            "Incorrect forecasting horizon."
        )

    print("All structural feature checks passed.")


def save_outputs(df, input_records):

    print("\n[6/6] Saving feature dataset...")

    OUTPUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    df.to_parquet(
        OUTPUT_PATH,
        index=False,
        compression="snappy",
    )

    summary = {

        "input_records": int(input_records),

        "model_ready_records": int(len(df)),

        "removed_records": int(
            input_records - len(df)
        ),

        "products": int(
            df["product_id"].nunique()
        ),

        "number_of_features": len(
            FEATURE_COLUMNS
        ),

        "forecast_horizon_days": HORIZON,

        "target": TARGET,

        "training_records": int(
            (df["split"] == "train").sum()
        ),

        "validation_records": int(
            (df["split"] == "validation").sum()
        ),

        "test_records": int(
            (df["split"] == "test").sum()
        ),

        "missing_feature_values": int(
            df[FEATURE_COLUMNS].isna()
            .sum()
            .sum()
        ),

        "feature_columns": FEATURE_COLUMNS,
    }

    REPORT_PATH.write_text(
        json.dumps(summary, indent=4),
        encoding="utf-8",
    )

    print("\n" + "=" * 70)
    print("FEATURE ENGINEERING SUMMARY")
    print("=" * 70)

    print(json.dumps(summary, indent=4))

    print("\nFeature dataset:", OUTPUT_PATH)

    print("Feature report:", REPORT_PATH)


def main():

    print("=" * 70)
    print("DECISIONTWIN AI - FEATURE ENGINEERING")
    print("=" * 70)

    print("\n[1/6] Loading Gold dataset...")

    df = load_data()

    input_records = len(df)

    df = build_features(df)

    df = enforce_split_boundaries(df)

    df = prepare_model_dataset(df)

    validate_features(df)

    save_outputs(df, input_records)

    print("\nFeature engineering completed successfully.")


if __name__ == "__main__":
    main()