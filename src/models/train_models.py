from pathlib import Path
import json
import time

import joblib
import numpy as np
import pandas as pd

from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import Ridge
from sklearn.ensemble import (
    RandomForestRegressor,
    HistGradientBoostingRegressor,
)
from threadpoolctl import threadpool_limits

from src.features.build_features import (
    FEATURE_COLUMNS,
    TARGET,
)

from src.models.train_baselines import (
    calculate_metrics,
    generate_predictions,
    evaluate_models,
)


ROOT_DIR = Path(__file__).resolve().parents[2]

DATA_PATH = (
    ROOT_DIR / "data/processed/forecast_features.parquet"
)

REPORT_DIR = ROOT_DIR / "docs/models"
EXPERIMENT_DIR = ROOT_DIR / "experiments"
MODEL_DIR = ROOT_DIR / "artifacts/models"

RANDOM_STATE = 42
VALIDATION_START = pd.Timestamp("2011-09-01")

CATEGORICAL_FEATURES = ["product_id"]

NUMERICAL_FEATURES = [
    column for column in FEATURE_COLUMNS
    if column not in CATEGORICAL_FEATURES
]


def load_data():
    """Load only training and validation records."""

    if not DATA_PATH.exists():
        raise FileNotFoundError(DATA_PATH)

    df = pd.read_parquet(
        DATA_PATH,
        filters=[
            ("split", "in", ["train", "validation"])
        ],
    )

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

    if train["target_end_date"].max() >= (
        validation["sales_date"].min()
    ):
        raise ValueError("Training target leakage.")

    if df[FEATURE_COLUMNS + [TARGET]].isna().any().any():
        raise ValueError("Missing model data.")

    print(f"Training records: {len(train):,}")
    print(f"Validation records: {len(validation):,}")
    print(f"Numerical features: {len(NUMERICAL_FEATURES)}")
    print(f"Categorical features: {len(CATEGORICAL_FEATURES)}")
    print("Test partition remains reserved.")

    return train, validation


def create_preprocessor(scale_numeric=False):
    """Construct model-specific feature preprocessing."""

    numerical_transformer = (
        StandardScaler()
        if scale_numeric
        else "passthrough"
    )

    return ColumnTransformer(
        transformers=[
            (
                "numeric",
                numerical_transformer,
                NUMERICAL_FEATURES,
            ),
            (
                "categorical",
                OneHotEncoder(
                    handle_unknown="ignore",
                    sparse_output=False,
                ),
                CATEGORICAL_FEATURES,
            ),
        ],
        remainder="drop",
    )


def create_models():
    """Create reproducible ML model pipelines."""

    models = {
        "ridge_regression": Pipeline([
            (
                "preprocessing",
                create_preprocessor(
                    scale_numeric=True
                ),
            ),
            (
                "model",
                Ridge(alpha=10.0),
            ),
        ]),

        "random_forest": Pipeline([
            (
                "preprocessing",
                create_preprocessor(),
            ),
            (
                "model",
                RandomForestRegressor(
                    n_estimators=200,
                    max_depth=12,
                    min_samples_leaf=5,
                    max_features=0.8,
                    random_state=RANDOM_STATE,
                    n_jobs=2,
                ),
            ),
        ]),

        "hist_gradient_boosting": Pipeline([
            (
                "preprocessing",
                create_preprocessor(),
            ),
            (
                "model",
                HistGradientBoostingRegressor(
                    learning_rate=0.05,
                    max_iter=250,
                    max_leaf_nodes=31,
                    min_samples_leaf=30,
                    l2_regularization=1.0,
                    early_stopping=False,
                    random_state=RANDOM_STATE,
                ),
            ),
        ]),
    }

    return models


def train_models(train, validation):

    X_train = train[FEATURE_COLUMNS]
    y_train = train[TARGET]

    X_validation = validation[FEATURE_COLUMNS]

    predictions, baseline_names = (
        generate_predictions(train, validation)
    )

    models = create_models()
    training_times = {}

    for name, model in models.items():

        print("\n" + "-" * 70)
        print(f"Training: {name}")
        print("-" * 70)

        start = time.perf_counter()

        # Limit native thread usage on the MacBook.
        with threadpool_limits(limits=2):

            model.fit(X_train, y_train)

            predicted = model.predict(X_validation)

        elapsed = time.perf_counter() - start

        predicted = np.asarray(
            predicted, dtype=float
        )

        if not np.isfinite(predicted).all():
            raise ValueError(
                f"Invalid predictions from {name}"
            )

        predictions[name] = np.clip(
            predicted, 0, None
        )

        training_times[name] = round(elapsed, 4)

        metrics = calculate_metrics(
            validation[TARGET],
            predictions[name],
        )

        print(f"Fit and prediction time: {elapsed:.2f}s")
        print(f"Validation MAE: {metrics['mae']:.4f}")
        print(f"Validation RMSE: {metrics['rmse']:.4f}")
        print(f"Validation WAPE: {metrics['wape']:.4f}%")

    all_names = baseline_names + list(models)

    return (
        models,
        predictions,
        all_names,
        baseline_names,
        training_times,
    )


def evaluate_product_performance(
    predictions, selected_model
):

    weekly = predictions.loc[
        (
            (predictions["sales_date"] - VALIDATION_START)
            .dt.days % 7
        ) == 0
    ]

    records = []

    for product_id, group in weekly.groupby(
        "product_id"
    ):

        metrics = calculate_metrics(
            group[TARGET],
            group[selected_model],
        )

        records.append({
            "product_id": str(product_id),
            "model": selected_model,
            **metrics,
        })

    return pd.DataFrame(records).sort_values(
        "mae",
        ascending=False,
    )


def save_results(
    train,
    models,
    predictions,
    results,
    baseline_names,
    training_times,
):

    for directory in [
        REPORT_DIR,
        EXPERIMENT_DIR,
        MODEL_DIR,
    ]:
        directory.mkdir(
            parents=True, exist_ok=True
        )

    weekly = results[
        results["evaluation"]
        == "non_overlapping_weekly"
    ].copy()

    # Prefer a simpler baseline if MAE is tied.
    weekly["complexity_rank"] = (
        ~weekly["model"].isin(baseline_names)
    ).astype(int)

    weekly = weekly.sort_values([
        "mae",
        "complexity_rank",
        "model",
    ])

    best_baseline = weekly[
        weekly["model"].isin(baseline_names)
    ].iloc[0]

    best_model = weekly.iloc[0]

    winner = str(best_model["model"])

    improvement = (
        (
            best_baseline["mae"]
            - best_model["mae"]
        )
        / best_baseline["mae"] * 100
    )

    results.to_csv(
        REPORT_DIR / "model_comparison.csv",
        index=False,
    )

    predictions.to_parquet(
        EXPERIMENT_DIR
        / "validation_predictions.parquet",
        index=False,
    )

    product_metrics = (
        evaluate_product_performance(
            predictions,
            winner,
        )
    )

    product_metrics.to_csv(
        REPORT_DIR / "product_forecast_metrics.csv",
        index=False,
    )

    artifact = {
        "model_name": winner,
        "feature_columns": FEATURE_COLUMNS,
        "forecast_horizon_days": 7,
        "target": TARGET,
        "pipeline": models.get(winner),
        "training_product_means": (
            train.groupby("product_id")[TARGET]
            .mean()
            .to_dict()
        ),
        "training_end": "2011-08-31",
    }

    model_path = (
        MODEL_DIR / "selected_forecast_candidate.joblib"
    )

    joblib.dump(
        artifact,
        model_path,
        compress=3,
    )

    summary = {
        "selected_model": winner,
        "selection_metric": "weekly_mae",
        "selected_model_mae": float(
            best_model["mae"]
        ),
        "best_baseline": str(
            best_baseline["model"]
        ),
        "best_baseline_mae": float(
            best_baseline["mae"]
        ),
        "improvement_over_baseline_pct": round(
            float(improvement), 4
        ),
        "training_records": len(train),
        "validation_records": len(predictions),
        "test_evaluated": False,
        "fit_and_prediction_times_seconds": training_times,
        "results": json.loads(
            results.to_json(orient="records")
        ),
    }

    summary_path = (
        REPORT_DIR / "model_comparison_summary.json"
    )

    summary_path.write_text(
        json.dumps(summary, indent=4),
        encoding="utf-8",
    )

    print("\n" + "=" * 80)
    print("NON-OVERLAPPING WEEKLY MODEL COMPARISON")
    print("=" * 80)

    print(
        weekly.drop(
            columns="complexity_rank"
        ).round(4).to_string(index=False)
    )

    print("\nSelected candidate:", winner)

    print(
        f"Best baseline MAE: "
        f"{best_baseline['mae']:.4f}"
    )

    print(
        f"Selected model MAE: "
        f"{best_model['mae']:.4f}"
    )

    print(
        f"Improvement over baseline: "
        f"{improvement:.2f}%"
    )

    print("\nPRODUCT-LEVEL VALIDATION METRICS")

    print(
        product_metrics.round(4)
        .to_string(index=False)
    )

    print("\nModel artifact:", model_path)
    print("Comparison report:", summary_path)
    print("Test partition has not been evaluated.")


def main():

    print("=" * 80)
    print("DECISIONTWIN AI - ADVANCED ML FORECASTING")
    print("=" * 80)

    print("\n[1/4] Loading training data...")
    train, validation = load_data()

    print("\n[2/4] Training ML models...")

    (
        models,
        predictions,
        model_names,
        baseline_names,
        training_times,
    ) = train_models(train, validation)

    print("\n[3/4] Evaluating all six models...")

    results = evaluate_models(
        predictions,
        model_names,
    )

    print("\n[4/4] Saving experiment results...")

    save_results(
        train,
        models,
        predictions,
        results,
        baseline_names,
        training_times,
    )

    print("\nAdvanced ML training completed successfully.")


if __name__ == "__main__":
    main()
