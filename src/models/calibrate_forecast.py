from pathlib import Path
import json

import numpy as np
import pandas as pd

from src.models.train_baselines import calculate_metrics


ROOT = Path(__file__).resolve().parents[2]

DATA_PATH = (
    ROOT / "data/processed/forecast_features.parquet"
)

MODEL_DIR = ROOT / "artifacts/models"
REPORT_DIR = ROOT / "docs/models"
EXPERIMENT_DIR = ROOT / "experiments"

TARGET = "target_sales_next_7_days"
MODEL_NAME = "moving_average_28"

TRAIN_END = pd.Timestamp("2011-08-31")
TEST_START = pd.Timestamp("2011-11-01")
TEST_END = pd.Timestamp("2011-11-30")

ALPHA = 0.10


def load_features(splits):

    df = pd.read_parquet(
        DATA_PATH,
        filters=[("split", "in", splits)],
    )

    for column in ["sales_date", "target_end_date"]:
        df[column] = pd.to_datetime(df[column])

    return df.sort_values(
        ["product_id", "sales_date"]
    ).reset_index(drop=True)


def point_forecast(df):

    predictions = (
        df["sales_rolling_mean_28"]
        .to_numpy(dtype=float) * 7
    )

    if not np.isfinite(predictions).all():
        raise ValueError("Invalid forecast inputs.")

    return np.maximum(predictions, 0)


def weekly_origins(df):

    mask = (
        (df["sales_date"] - TEST_START)
        .dt.days % 7 == 0
    )

    return df.loc[mask].copy()


def calibrate(train):

    print("\n[2/5] Calibrating historical forecast errors...")

    if train["target_end_date"].max() > TRAIN_END:
        raise ValueError("Calibration boundary violation.")

    history = weekly_origins(train)

    history["prediction"] = point_forecast(history)

    history["residual"] = (
        history[TARGET] - history["prediction"]
    )

    profiles = {}

    for product_id, group in history.groupby("product_id"):

        residuals = group["residual"].to_numpy(
            dtype=float
        )

        if len(residuals) < 20:
            raise ValueError(
                f"Insufficient history for {product_id}"
            )

        if not np.isfinite(residuals).all():
            raise ValueError("Invalid residual values.")

        lower, upper = np.quantile(
            residuals,
            [ALPHA / 2, 1 - ALPHA / 2],
        )

        profiles[str(product_id)] = {
            "calibration_records": int(len(residuals)),
            "residual_mean": float(residuals.mean()),
            "residual_std": float(
                residuals.std(ddof=1)
            ),
            "residual_q05": float(lower),
            "residual_q95": float(upper),
            "residuals": residuals.tolist(),
        }

    print(f"Calibrated products: {len(profiles)}")
    print(f"Historical weekly residuals: {len(history):,}")

    return profiles, history


def predict_intervals(df, profiles):

    result = df[
        ["product_id", "sales_date",
         "target_end_date", TARGET]
    ].copy()

    result["prediction"] = point_forecast(df)

    lower_errors = result["product_id"].map(
        lambda product: profiles[str(product)]["residual_q05"]
    )

    upper_errors = result["product_id"].map(
        lambda product: profiles[str(product)]["residual_q95"]
    )

    result["lower_90"] = (
        result["prediction"] + lower_errors
    ).clip(lower=0)

    result["upper_90"] = (
        result["prediction"] + upper_errors
    ).clip(lower=0)

    if (
        result["lower_90"] > result["upper_90"]
    ).any():
        raise ValueError("Invalid prediction intervals.")

    result["covered"] = (
        (result[TARGET] >= result["lower_90"])
        & (result[TARGET] <= result["upper_90"])
    )

    result["interval_width"] = (
        result["upper_90"] - result["lower_90"]
    )

    return result


def evaluate(df):

    metrics = calculate_metrics(
        df[TARGET],
        df["prediction"],
    )

    metrics["interval_coverage_pct"] = round(
        float(df["covered"].mean() * 100), 4
    )

    metrics["mean_interval_width"] = round(
        float(df["interval_width"].mean()), 4
    )

    return metrics


def main():

    print("=" * 70)
    print("DECISIONTWIN AI - FORECAST CALIBRATION")
    print("=" * 70)

    print("\n[1/5] Locking selected forecasting model...")

    selection = json.loads(
        (REPORT_DIR / "model_comparison_summary.json")
        .read_text()
    )

    if selection["selected_model"] != MODEL_NAME:
        raise ValueError("Unexpected selected model.")

    print(f"Selected model: {MODEL_NAME}")

    train = load_features(["train"])

    profiles, history = calibrate(train)

    for directory in [
        MODEL_DIR, REPORT_DIR, EXPERIMENT_DIR
    ]:
        directory.mkdir(
            parents=True,
            exist_ok=True,
        )

    # Save calibration before loading test observations.
    artifact = {
        "model_name": MODEL_NAME,
        "forecast_horizon_days": 7,
        "nominal_coverage": 0.90,
        "calibration_end": str(TRAIN_END.date()),
        "method": "empirical_signed_residuals",
        "products": profiles,
    }

    profile_path = (
        MODEL_DIR / "forecast_uncertainty.json"
    )

    profile_path.write_text(
        json.dumps(artifact, indent=4, allow_nan=False),
        encoding="utf-8",
    )

    history.to_parquet(
        EXPERIMENT_DIR / "calibration_residuals.parquet",
        index=False,
    )

    print("\n[3/5] Loading held-out test partition...")

    test = load_features(["test"])

    if len(test) != 480:
        raise ValueError("Unexpected test record count.")

    if test["sales_date"].min() < TEST_START:
        raise ValueError("Invalid test start date.")

    if test["target_end_date"].max() > TEST_END:
        raise ValueError("Invalid test target boundary.")

    predictions = predict_intervals(test, profiles)

    weekly = weekly_origins(predictions)

    if len(weekly) != 80:
        raise ValueError("Unexpected weekly test count.")

    print("\n[4/5] Evaluating held-out forecasts...")

    all_metrics = evaluate(predictions)
    weekly_metrics = evaluate(weekly)

    product_metrics = []

    for product_id, group in weekly.groupby("product_id"):

        product_metrics.append({
            "product_id": str(product_id),
            **evaluate(group),
        })

    product_report = pd.DataFrame(product_metrics)

    print("\n[5/5] Saving final evaluation results...")

    predictions.to_parquet(
        EXPERIMENT_DIR / "test_predictions.parquet",
        index=False,
    )

    product_report.to_csv(
        REPORT_DIR / "test_product_metrics.csv",
        index=False,
    )

    summary = {
        "selected_model": MODEL_NAME,
        "forecast_horizon_days": 7,
        "calibration_records": len(history),
        "calibrated_products": len(profiles),
        "test_evaluated": True,
        "nominal_interval_coverage_pct": 90,
        "all_test_origins": all_metrics,
        "non_overlapping_weekly": weekly_metrics,
    }

    summary_path = (
        REPORT_DIR / "final_test_summary.json"
    )

    summary_path.write_text(
        json.dumps(summary, indent=4, allow_nan=False),
        encoding="utf-8",
    )

    print("\n" + "=" * 70)
    print("FINAL HELD-OUT TEST RESULTS")
    print("=" * 70)

    print(json.dumps(summary, indent=4))

    print("\nPRODUCT-LEVEL TEST PERFORMANCE")

    print(
        product_report.round(4)
        .to_string(index=False)
    )

    print("\nUncertainty artifact:", profile_path)
    print("Evaluation report:", summary_path)

    print("\nForecast evaluation completed successfully.")


if __name__ == "__main__":
    main()
