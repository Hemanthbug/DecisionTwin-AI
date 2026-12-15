from pathlib import Path
import json
import math

import numpy as np
import pandas as pd

from src.simulation.business_engine import (
    BusinessScenario,
    validate_scenario,
)


ROOT = Path(__file__).resolve().parents[2]

UNCERTAINTY_PATH = (
    ROOT / "artifacts/models/forecast_uncertainty.json"
)

BUSINESS_PATH = (
    ROOT / "docs/simulation/business_simulation.json"
)

REPORT_DIR = ROOT / "docs/simulation"
EXPERIMENT_DIR = ROOT / "experiments"

N_SIMULATIONS = 10_000
RANDOM_SEED = 42
TAIL_FRACTION = 0.05


def sample_forecast_residuals(
    residuals,
    n_simulations=N_SIMULATIONS,
    seed=RANDOM_SEED,
):
    """Bootstrap historical forecast errors."""

    residuals = np.asarray(
        residuals, dtype=float
    )

    if residuals.ndim != 1 or residuals.size == 0:
        raise ValueError(
            "Residuals must be a nonempty 1D array."
        )

    if not np.isfinite(residuals).all():
        raise ValueError(
            "Residuals must contain finite values."
        )

    if n_simulations <= 0:
        raise ValueError(
            "Simulation count must be positive."
        )

    rng = np.random.default_rng(seed)

    return rng.choice(
        residuals,
        size=n_simulations,
        replace=True,
    )


def simulate_monte_carlo(
    scenario,
    sampled_residuals,
):
    """Evaluate business outcomes using vectorized arrays."""

    validate_scenario(scenario)

    residuals = np.asarray(
        sampled_residuals, dtype=float
    )

    if (
        residuals.ndim != 1
        or residuals.size == 0
        or not np.isfinite(residuals).all()
    ):
        raise ValueError("Invalid sampled residuals.")

    # 1. Uncertain weekly sales at reference price

    reference_sales = np.maximum(
        0,
        scenario.baseline_weekly_sales + residuals,
    )

    # 2. Price adjustment under assumed elasticity

    price_multiplier = (
        scenario.selling_price
        / scenario.reference_price
    ) ** scenario.price_elasticity

    adjusted_sales = (
        reference_sales * price_multiplier
    )

    if not np.isfinite(adjusted_sales).all():
        raise ValueError("Invalid simulated sales.")

    if np.any(adjusted_sales >= 2**62):
        raise ValueError("Simulated sales too large.")

    # Use the same rounding as the deterministic engine.

    potential_sales = np.floor(
        adjusted_sales + 0.5
    ).astype(np.int64)

    # 3. Inventory constraints

    available_inventory = (
        scenario.opening_inventory
        + scenario.reorder_quantity
    )

    units_sold = np.minimum(
        potential_sales,
        available_inventory,
    )

    remaining_inventory = (
        available_inventory - units_sold
    )

    missed_sales = (
        potential_sales - units_sold
    )

    # 4. Financial outcomes

    revenue = (
        units_sold * scenario.selling_price
    )

    cogs = (
        units_sold * scenario.unit_cost
    )

    procurement_outflow = (
        scenario.reorder_quantity
        * scenario.unit_cost
    )

    holding_cost = (
        remaining_inventory
        * scenario.holding_cost_per_unit
    )

    operating_profit = (
        revenue
        - cogs
        - scenario.fixed_cost
        - holding_cost
    )

    operating_cash_flow = (
        revenue
        - procurement_outflow
        - scenario.fixed_cost
        - holding_cost
    )

    result = pd.DataFrame({

        "simulation_id": np.arange(
            1, len(residuals) + 1
        ),

        "sampled_residual": residuals,

        "reference_sales": reference_sales,

        "potential_sales": potential_sales,

        "available_inventory": available_inventory,

        "units_sold": units_sold,

        "remaining_inventory": remaining_inventory,

        "missed_sales": missed_sales,

        "revenue": revenue,

        "cost_of_goods_sold": cogs,

        "procurement_cash_outflow": (
            procurement_outflow
        ),

        "holding_cost": holding_cost,

        "operating_profit": operating_profit,

        "operating_cash_flow": operating_cash_flow,

        "stockout": missed_sales > 0,

        "loss": operating_profit < -1e-9,
    })

    validate_simulations(result)

    return result


def validate_simulations(df):
    """Check inventory and financial consistency."""

    if df.empty:
        raise ValueError("Empty simulation results.")

    numeric = df.select_dtypes(
        include=[np.number]
    )

    if not np.isfinite(numeric.to_numpy()).all():
        raise ValueError("Non-finite simulation results.")

    for column in [
        "potential_sales",
        "units_sold",
        "remaining_inventory",
        "missed_sales",
    ]:

        if (df[column] < 0).any():
            raise ValueError(
                f"Negative values in {column}."
            )

    if not (
        df["units_sold"]
        + df["remaining_inventory"]
        == df["available_inventory"]
    ).all():

        raise ValueError(
            "Inventory reconciliation failed."
        )

    if not (
        df["units_sold"]
        + df["missed_sales"]
        == df["potential_sales"]
    ).all():

        raise ValueError(
            "Sales reconciliation failed."
        )


def summarize_simulations(df):
    """Calculate profit, inventory and downside metrics."""

    profits = df["operating_profit"].to_numpy(
        dtype=float
    )

    p05, p50, p95 = np.quantile(
        profits,
        [0.05, 0.50, 0.95],
    )

    # CVaR: average of the worst 5% of outcomes.

    tail_count = max(
        1,
        math.ceil(
            len(profits) * TAIL_FRACTION
        ),
    )

    worst_outcomes = np.sort(
        profits
    )[:tail_count]

    total_potential = df[
        "potential_sales"
    ].sum()

    fill_rate = (
        df["units_sold"].sum()
        / total_potential * 100
        if total_potential > 0 else None
    )

    return {

        "simulations": int(len(df)),

        "expected_potential_sales": float(
            df["potential_sales"].mean()
        ),

        "expected_units_sold": float(
            df["units_sold"].mean()
        ),

        "expected_revenue": float(
            df["revenue"].mean()
        ),

        "expected_profit": float(
            profits.mean()
        ),

        "median_profit": float(p50),

        "profit_std": float(
            profits.std(ddof=0)
        ),

        "profit_p05": float(p05),

        "profit_p95": float(p95),

        "profit_cvar_05": float(
            worst_outcomes.mean()
        ),

        "probability_of_loss_pct": float(
            df["loss"].mean() * 100
        ),

        "stockout_probability_pct": float(
            df["stockout"].mean() * 100
        ),

        "expected_remaining_inventory": float(
            df["remaining_inventory"].mean()
        ),

        "expected_missed_sales": float(
            df["missed_sales"].mean()
        ),

        "expected_fill_rate_pct": (
            float(fill_rate)
            if fill_rate is not None else None
        ),

        "expected_cash_flow": float(
            df["operating_cash_flow"].mean()
        ),
    }


def load_simulation_inputs():

    business = json.loads(
        BUSINESS_PATH.read_text()
    )

    uncertainty = json.loads(
        UNCERTAINTY_PATH.read_text()
    )

    context = business["forecast_context"]

    product_id = str(context["product_id"])

    if uncertainty["model_name"] != "moving_average_28":
        raise ValueError(
            "Uncertainty model mismatch."
        )

    if uncertainty["forecast_horizon_days"] != 7:
        raise ValueError(
            "Forecast horizon mismatch."
        )

    if pd.Timestamp(
        uncertainty["calibration_end"]
    ) > pd.Timestamp(context["as_of_date"]):

        raise ValueError(
            "Calibration uses future observations."
        )

    profile = uncertainty["products"][product_id]

    residuals = profile["residuals"]

    if len(residuals) < 20:
        raise ValueError(
            "Insufficient calibration residuals."
        )

    scenarios = {

        name: BusinessScenario(
            **details["inputs"]
        )

        for name, details
        in business["scenarios"].items()
    }

    baseline = scenarios["baseline"]

    if not math.isclose(
        baseline.baseline_weekly_sales,
        context["baseline_weekly_sales"],
    ):
        raise ValueError("Forecast context mismatch.")

    for scenario in scenarios.values():

        if not math.isclose(
            scenario.baseline_weekly_sales,
            baseline.baseline_weekly_sales,
        ):
            raise ValueError(
                "Scenarios must share the same forecast."
            )

        if not math.isclose(
            scenario.reference_price,
            baseline.reference_price,
        ):
            raise ValueError(
                "Scenarios must share a reference price."
            )

    return (
        context,
        scenarios,
        residuals,
    )


def main():

    print("=" * 80)
    print("DECISIONTWIN AI - MONTE CARLO SIMULATION")
    print("=" * 80)

    print("\n[1/5] Loading forecast and business assumptions...")

    context, scenarios, residuals = (
        load_simulation_inputs()
    )

    print("Product:", context["product_id"])

    print(
        "Baseline forecast:",
        context["baseline_weekly_sales"],
    )

    print(
        "Product calibration residuals:",
        len(residuals),
    )

    print("\n[2/5] Sampling historical forecast errors...")

    sampled_residuals = (
        sample_forecast_residuals(residuals)
    )

    print(
        "Simulations per scenario:",
        len(sampled_residuals),
    )

    print("\n[3/5] Evaluating business scenarios...")

    all_results = []
    summaries = []

    # Common random numbers: each scenario uses
    # the same sampled forecast errors.

    baseline_simulations = simulate_monte_carlo(
        scenarios["baseline"],
        sampled_residuals,
    )

    baseline_profits = baseline_simulations[
        "operating_profit"
    ].to_numpy()

    baseline_mean_profit = float(
        baseline_profits.mean()
    )

    for name, scenario in scenarios.items():

        print("Simulating:", name)

        simulations = simulate_monte_carlo(
            scenario,
            sampled_residuals,
        )

        summary = summarize_simulations(
            simulations
        )

        profits = simulations[
            "operating_profit"
        ].to_numpy()

        summary["scenario"] = name

        summary["selling_price"] = (
            scenario.selling_price
        )

        summary["reorder_quantity"] = (
            scenario.reorder_quantity
        )

        summary["expected_profit_change"] = (
            summary["expected_profit"]
            - baseline_mean_profit
        )

        summary["probability_beating_baseline_pct"] = (
            float(
                np.mean(
                    profits > baseline_profits + 1e-9
                ) * 100
            )
        )

        summaries.append(summary)

        simulations["scenario"] = name

        all_results.append(simulations)

    print("\n[4/5] Comparing risk and profitability...")

    comparison = pd.DataFrame(
        summaries
    ).sort_values(
        "expected_profit",
        ascending=False,
    )

    display_columns = [

        "scenario",

        "expected_profit",

        "profit_p05",

        "profit_cvar_05",

        "probability_of_loss_pct",

        "stockout_probability_pct",

        "expected_missed_sales",

        "expected_profit_change",
    ]

    print("\nMONTE CARLO SCENARIO COMPARISON")

    print(
        comparison[display_columns]
        .round(2)
        .to_string(index=False)
    )

    print("\n[5/5] Saving simulation artifacts...")

    REPORT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    EXPERIMENT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    comparison.to_csv(
        REPORT_DIR / "monte_carlo_comparison.csv",
        index=False,
    )

    combined = pd.concat(
        all_results,
        ignore_index=True,
    )

    combined.to_parquet(
        EXPERIMENT_DIR / "monte_carlo_results.parquet",
        index=False,
        compression="snappy",
    )

    report = {

        "forecast_context": context,

        "simulation_method": (
            "empirical_residual_bootstrap"
        ),

        "random_seed": RANDOM_SEED,

        "simulations_per_scenario": N_SIMULATIONS,

        "total_simulations": int(len(combined)),

        "calibration_residuals": len(residuals),

        "scenario_count": len(scenarios),

        "highest_expected_profit_scenario": str(
            comparison.iloc[0]["scenario"]
        ),

        "lowest_loss_probability_scenario": str(
            comparison.sort_values(
                [
                    "probability_of_loss_pct",
                    "expected_profit",
                ],
                ascending=[True, False],
            ).iloc[0]["scenario"]
        ),

        "results": json.loads(
            comparison.to_json(
                orient="records"
            )
        ),
    }

    report_path = (
        REPORT_DIR / "monte_carlo_summary.json"
    )

    report_path.write_text(
        json.dumps(
            report,
            indent=4,
            allow_nan=False,
        ),
        encoding="utf-8",
    )

    print(
        "\nTotal simulated outcomes:",
        f"{len(combined):,}",
    )

    print(
        "Highest expected profit:",
        report["highest_expected_profit_scenario"],
    )

    print(
        "Lowest probability of loss:",
        report["lowest_loss_probability_scenario"],
    )

    print("\nReport:", report_path)

    print("\nMonte Carlo simulation completed.")


if __name__ == "__main__":
    main()
