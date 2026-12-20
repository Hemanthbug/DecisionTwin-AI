from dataclasses import asdict
from pathlib import Path
import json
import math

import duckdb
import numpy as np
import pandas as pd

from src.simulation.business_engine import (
    BusinessScenario,
    build_forecast_context,
)

from src.simulation.monte_carlo import (
    sample_forecast_residuals,
    simulate_monte_carlo,
    summarize_simulations,
)

from src.optimization.decision_optimizer import (
    OptimizationConstraints,
)


ROOT = Path(__file__).resolve().parents[2]

OUTPUT_PATH = (
    ROOT / "frontend/public/data/decisiontwin-demo.json"
)

REPORT_PATH = (
    ROOT / "docs/export/demo_export_summary.json"
)

AS_OF_DATE = "2011-11-30"
DEFAULT_PRODUCT = "84077"

N_SIMULATIONS = 10_000
RANDOM_SEED = 42
HISTORY_DAYS = 90


def read_json(relative_path):

    return json.loads(
        (ROOT / relative_path).read_text()
    )


def load_product_names():

    database = (
        ROOT / "database/decisiontwin.duckdb"
    )

    with duckdb.connect(
        str(database),
        read_only=True,
    ) as con:

        rows = con.execute("""
            SELECT product_id, product_name
            FROM dim_product
        """).fetchall()

    return {
        str(product_id): str(name)
        if name is not None
        else str(product_id)

        for product_id, name in rows
    }


def compress_bootstrap(residuals):

    sampled = sample_forecast_residuals(
        residuals,
        n_simulations=N_SIMULATIONS,
        seed=RANDOM_SEED,
    )

    values, counts = np.unique(
        sampled,
        return_counts=True,
    )

    result = [

        {
            "residual": float(value),
            "count": int(count),
        }

        for value, count
        in zip(values, counts)
    ]

    if sum(
        item["count"] for item in result
    ) != N_SIMULATIONS:

        raise ValueError(
            "Bootstrap sample count mismatch."
        )

    return result


def default_business_scenario(context):

    forecast = context.baseline_weekly_sales

    return BusinessScenario(

        baseline_weekly_sales=forecast,

        reference_price=context.reference_price,

        selling_price=context.reference_price,

        unit_cost=round(
            context.reference_price * 0.60,
            2,
        ),

        opening_inventory=math.ceil(
            forecast * 0.70
        ),

        reorder_quantity=math.ceil(
            forecast * 0.30
        ),

        fixed_cost=100.0,

        holding_cost_per_unit=0.05,

        price_elasticity=-1.0,
    )


def default_constraints(context):

    pence = round(
        context.reference_price * 100
    )

    # Approximately +/-17% around reference price.
    # Preserves the existing 24-34p demo bounds.

    minimum = max(
        1,
        pence * 83 // 100,
    )

    maximum = (
        pence * 117 + 99
    ) // 100

    return OptimizationConstraints(

        min_price_pence=minimum,

        max_price_pence=maximum,
    )


def export_history(panel, product_id):

    cutoff = pd.Timestamp(AS_OF_DATE)

    history = panel.loc[

        (
            panel["product_id"].astype(str)
            == str(product_id)
        )

        & (
            panel["sales_date"] <= cutoff
        )

    ].sort_values(
        "sales_date"
    ).tail(HISTORY_DAYS)

    records = []

    for row in history.itertuples(index=False):

        price = (
            None
            if pd.isna(
                row.weighted_average_selling_price
            )
            else float(
                row.weighted_average_selling_price
            )
        )

        records.append({

            "date": str(row.sales_date.date()),

            "units_sold": int(
                row.gross_units_sold
            ),

            "cancelled_units": int(
                row.cancelled_units
            ),

            "gross_sales_value": float(
                row.gross_sales_value
            ),

            "selling_price": price,
        })

    return records


def export_product(
    panel,
    product_id,
    names,
    uncertainty,
    product_metrics,
):

    context = build_forecast_context(

        panel,

        product_id=product_id,

        as_of_date=AS_OF_DATE,
    )

    profile = uncertainty["products"][product_id]

    residuals = [
        float(value)
        for value in profile["residuals"]
    ]

    baseline = default_business_scenario(
        context
    )

    constraints = default_constraints(
        context
    )

    lower = max(

        0.0,

        context.baseline_weekly_sales
        + profile["residual_q05"],
    )

    upper = max(

        0.0,

        context.baseline_weekly_sales
        + profile["residual_q95"],
    )

    return {

        "product_id": product_id,

        "product_name": names.get(
            product_id,
            product_id,
        ),

        "forecast": asdict(context),

        "prediction_interval": {

            "nominal_coverage_pct": 90,

            "lower": float(lower),

            "upper": float(upper),
        },

        "uncertainty": {

            "calibration_records": len(
                residuals
            ),

            "calibration_end": uncertainty[
                "calibration_end"
            ],

            "residuals": residuals,

            "bootstrap": compress_bootstrap(
                residuals
            ),
        },

        "history": export_history(
            panel,
            product_id,
        ),

        "default_scenario": asdict(
            baseline
        ),

        "default_constraints": asdict(
            constraints
        ),

        "historical_test_metrics": (
            product_metrics.get(product_id)
        ),
    }


def verify_python_parity(
    products,
    optimization,
):

    product = next(

        item for item in products

        if item["product_id"] == DEFAULT_PRODUCT
    )

    bootstrap = product[
        "uncertainty"
    ]["bootstrap"]

    expanded = np.repeat(

        [item["residual"] for item in bootstrap],

        [item["count"] for item in bootstrap],
    )

    scenario = BusinessScenario(
        **product["default_scenario"]
    )

    actual = summarize_simulations(

        simulate_monte_carlo(
            scenario,
            expanded,
        )
    )

    expected = optimization["baseline"]

    for metric in [

        "expected_profit",

        "profit_cvar_05",

        "probability_of_loss_pct",

        "expected_fill_rate_pct",

        "stockout_probability_pct",

        "expected_cash_flow",
    ]:

        if not np.isclose(

            actual[metric],

            expected[metric],

            rtol=0,

            atol=1e-6,
        ):

            raise ValueError(
                f"Python parity failed: {metric}"
            )

    if (
        product["default_constraints"]
        != optimization["constraints"]
    ):

        raise ValueError(
            "Demo constraints do not match benchmark."
        )

    print(
        "Python benchmark parity verified."
    )


def main():

    print("=" * 70)
    print("DECISIONTWIN AI - PRODUCTION DATA EXPORT")
    print("=" * 70)

    print("\n[1/5] Loading data and model artifacts...")

    panel = pd.read_parquet(

        ROOT
        / "data/processed/daily_product_panel.parquet"
    )

    panel["sales_date"] = pd.to_datetime(
        panel["sales_date"]
    )

    names = load_product_names()

    uncertainty = read_json(

        "artifacts/models/forecast_uncertainty.json"
    )

    if uncertainty["model_name"] != "moving_average_28":
        raise ValueError("Unexpected model.")

    if uncertainty["forecast_horizon_days"] != 7:
        raise ValueError("Unexpected forecast horizon.")

    if pd.Timestamp(
        uncertainty["calibration_end"]
    ) > pd.Timestamp(AS_OF_DATE):

        raise ValueError(
            "Future calibration information detected."
        )

    final_test = read_json(

        "docs/models/final_test_summary.json"
    )

    model_comparison = read_json(

        "docs/models/model_comparison_summary.json"
    )

    optimization = read_json(

        "docs/optimization/optimization_summary.json"
    )

    metrics = pd.read_csv(

        ROOT / "docs/models/test_product_metrics.csv",

        dtype={"product_id": str},
    )

    product_metrics = {

        item["product_id"]: item

        for item in json.loads(

            metrics.to_json(orient="records")
        )
    }

    print("\n[2/5] Exporting product catalog...")

    product_ids = sorted(

        panel["product_id"]
        .astype(str)
        .unique()
        .tolist()
    )

    if len(product_ids) != 20:
        raise ValueError(
            "Unexpected product count."
        )

    products = []

    for product_id in product_ids:

        exported = export_product(

            panel,

            product_id,

            names,

            uncertainty,

            product_metrics,
        )

        products.append(exported)

        print(

            product_id,

            "|",

            exported["product_name"],

            "| Forecast:",

            round(
                exported["forecast"][
                    "baseline_weekly_sales"
                ],
                2,
            ),
        )

    print("\n[3/5] Validating production data...")

    for item in products:

        history = item["history"]

        if len(history) != HISTORY_DAYS:
            raise ValueError(
                "Incomplete exported sales history."
            )

        if history[-1]["date"] != AS_OF_DATE:
            raise ValueError(
                "Invalid history cutoff."
            )

        if item["prediction_interval"]["lower"] > (
            item["prediction_interval"]["upper"]
        ):
            raise ValueError(
                "Invalid prediction interval."
            )

        if item["historical_test_metrics"] is None:
            raise ValueError(
                "Missing product evaluation metrics."
            )

    verify_python_parity(
        products,
        optimization,
    )

    print("\n[4/5] Building browser data package...")

    payload = {

        "schema_version": "1.0.0",

        "application": "DecisionTwin AI",

        "currency": "USD",

        "demo_mode": "historical",

        "as_of_date": AS_OF_DATE,

        "default_product_id": DEFAULT_PRODUCT,

        "forecast_horizon_days": 7,

        "simulation_count": N_SIMULATIONS,

        "random_seed": RANDOM_SEED,

        "data_source": {

            "name": "UCI Online Retail II",

            "author": "Daqing Chen",

            "doi": "10.24432/C5CG6D",

            "license": "CC BY 4.0",

            "url": (
                "https://doi.org/10.24432/C5CG6D"
            ),

            "transformations": (
                "Reconciled, filtered and aggregated "
                "historical retail transactions."
            ),
        },

        "model_evaluation": {

            "selected_model": "moving_average_28",

            "validation_results": model_comparison[
                "results"
            ],

            "held_out_test": final_test,
        },

        "products": products,

        "benchmark": {

            "product_id": DEFAULT_PRODUCT,

            "constraints": optimization[
                "constraints"
            ],

            "baseline": optimization[
                "baseline"
            ],

            "expected_status": optimization[
                "status"
            ],

            "expected_candidate_count": optimization[
                "candidate_count"
            ],

            "expected_feasible_count": optimization[
                "feasible_candidate_count"
            ],

            "best_diagnostic_candidate": optimization[
                "best_risk_adjusted_candidate_ignoring_soft_constraints"
            ],

            "reference_order_quantities": [
                240, 321, 402
            ],
        },

        "limitations": [

            "This is a historical retail demonstration, "
            "not a live sales forecast.",

            "Recorded sales are a proxy for demand.",

            "Business costs, inventory and price "
            "elasticity are illustrative assumptions.",

            "Prediction intervals are empirical "
            "estimates, not guarantees.",

            "Product display names use warehouse labels.",

            "Simulation probabilities are conditional "
            "on historical residuals and assumptions.",
        ],
    }

    OUTPUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUTPUT_PATH.write_text(

        json.dumps(
            payload,
            allow_nan=False,
            separators=(",", ":"),
        ),

        encoding="utf-8",
    )

    print("\n[5/5] Saving export verification report...")

    summary = {

        "products": len(products),

        "historical_product_days": sum(

            len(item["history"])

            for item in products
        ),

        "historical_residuals": sum(

            item["uncertainty"][
                "calibration_records"
            ]

            for item in products
        ),

        "bootstrap_samples_per_product": (
            N_SIMULATIONS
        ),

        "python_benchmark_verified": True,

        "export_size_bytes": (
            OUTPUT_PATH.stat().st_size
        ),

        "schema_version": "1.0.0",

        "contains_customer_identifiers": False,

        "contains_invoice_identifiers": False,
    }

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    REPORT_PATH.write_text(

        json.dumps(summary, indent=4),

        encoding="utf-8",
    )

    print(json.dumps(summary, indent=4))

    print("\nExport:", OUTPUT_PATH)

    print("\nProduction data export completed.")


if __name__ == "__main__":
    main()
