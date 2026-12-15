from pathlib import Path
import json

import numpy as np
import pandas as pd

from sklearn.metrics import (
    mean_absolute_error,
    mean_squared_error,
    r2_score,
)


ROOT_DIR = Path(__file__).resolve().parents[2]

DATA_PATH = (
    ROOT_DIR / "data/processed/forecast_features.parquet"
)

REPORT_DIR = ROOT_DIR / "docs/models"

EXPERIMENT_DIR = ROOT_DIR / "experiments"

TARGET = "target_sales_next_7_days"

VALIDATION_START = pd.Timestamp("2011-09-01")


def calculate_metrics(actual, predicted):

    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)

    if len(actual) == 0:
        raise ValueError("Empty evaluation dataset.")

    denominator = np.abs(actual).sum()

    mae = mean_absolute_error(actual, predicted)

    rmse = np.sqrt(
        mean_squared_error(actual, predicted)
    )

    wape = (
        np.abs(actual - predicted).sum()
        / denominator * 100
        if denominator > 0 else None
    )

    bias = np.mean(predicted - actual)

    r2 = (
        r2_score(actual, predicted)
        if len(actual) > 1
        and np.var(actual) > 0
        else None
    )

    return {
        "mae": round(float(mae), 6),
        "rmse": round(float(rmse), 6),
        "wape": (
            round(float(wape), 6)
            if wape is not None else None
        ),
        "bias": round(float(bias), 6),
        "r2": (
            round(float(r2), 6)
            if r2 is not None else None
        ),
        "records": int(len(actual)),
    }


def load_data():

    if not DATA_PATH.exists():
        raise FileNotFoundError(DATA_PATH)

    df = pd.read_parquet(DATA_PATH)

    df["sales_date"] = pd.to_datetime(
        df["sales_date"]
    )

    train = df[df["split"] == "train"].copy()

    validation = df[
        df["split"] == "validation"
    ].copy()

    if len(train) != 11788:
        raise ValueError("Unexpected training count.")

    if len(validation) != 1100:
        raise ValueError("Unexpected validation count.")

    print(f"Training records: {len(train):,}")

    print(
        f"Validation records: {len(validation):,}"
    )

    print("Test partition reserved for final evaluation.")

    return train, validation


def generate_predictions(train, validation):

    result = validation[
        ["product_id", "sales_date", TARGET]
    ].copy()

    # Model 1: Product-level training target mean

    product_means = (
        train.groupby("product_id")[TARGET].mean()
    )

    result["historical_mean"] = (
        result["product_id"].map(product_means)
    )

    # Model 2: Previous seven-day total

    result["previous_week"] = (
        validation["sales_rolling_mean_7"] * 7
    )

    # Model 3: Previous 28-day daily mean x 7

    result["moving_average_28"] = (
        validation["sales_rolling_mean_28"] * 7
    )

    models = [
        "historical_mean",
        "previous_week",
        "moving_average_28",
    ]

    if result[models].isna().any().any():
        raise ValueError("Missing baseline predictions.")

    if not np.isfinite(
        result[models].to_numpy(dtype=float)
    ).all():
        raise ValueError("Invalid baseline predictions.")

    result[models] = result[models].clip(lower=0)

    return result, models


def evaluate_models(predictions, models):

    records = []

    # Consecutive daily origins overlap.
    # Also evaluate origins seven days apart.

    weekly_mask = (
        (predictions["sales_date"] - VALIDATION_START)
        .dt.days % 7 == 0
    )

    weekly_predictions = predictions.loc[
        weekly_mask
    ]

    print(
        "\nNon-overlapping weekly predictions:",
        len(weekly_predictions),
    )

    for evaluation_type, subset in [
        ("all_validation_origins", predictions),
        ("non_overlapping_weekly", weekly_predictions),
    ]:

        for model in models:

            metrics = calculate_metrics(
                subset[TARGET],
                subset[model],
            )

            records.append({
                "model": model,
                "evaluation": evaluation_type,
                **metrics,
            })

    results = pd.DataFrame(records)

    return results.sort_values(
        ["evaluation", "mae"]
    ).reset_index(drop=True)


def save_results(predictions, results):

    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    EXPERIMENT_DIR.mkdir(
        parents=True, exist_ok=True
    )

    results.to_csv(
        REPORT_DIR / "baseline_metrics.csv",
        index=False,
    )

    predictions.to_parquet(
        EXPERIMENT_DIR / "baseline_predictions.parquet",
        index=False,
    )

    weekly = results[
        results["evaluation"]
        == "non_overlapping_weekly"
    ]

    best = weekly.sort_values("mae").iloc[0]

    summary = {
        "forecast_horizon_days": 7,
        "target": TARGET,
        "selection_metric": "mae",
        "selection_evaluation": "non_overlapping_weekly",
        "best_baseline": str(best["model"]),
        "best_baseline_mae": float(best["mae"]),
        "test_evaluated": False,
        "results": json.loads(
            results.to_json(orient="records")
        ),
    }

    report_path = (
        REPORT_DIR / "baseline_summary.json"
    )

    report_path.write_text(
        json.dumps(summary, indent=4),
        encoding="utf-8",
    )

    print("\n" + "=" * 80)
    print("BASELINE MODEL COMPARISON")
    print("=" * 80)

    print(
        results.round(4).to_string(index=False)
    )

    print("\nBest baseline:", best["model"])
    print(f"Best MAE: {best['mae']:.4f}")

    print("\nSaved results:", report_path)

    print("\nTest data has not been evaluated.")


def main():

    print("=" * 80)
    print("DECISIONTWIN AI - BASELINE FORECASTING")
    print("=" * 80)

    print("\n[1/4] Loading model dataset...")
    train, validation = load_data()

    print("\n[2/4] Generating baseline predictions...")
    predictions, models = generate_predictions(
        train, validation
    )

    print("\n[3/4] Evaluating baseline models...")
    results = evaluate_models(
        predictions, models
    )

    print("\n[4/4] Saving experiment results...")
    save_results(predictions, results)

    print("\nBaseline forecasting completed successfully.")


if __name__ == "__main__":
    main()
