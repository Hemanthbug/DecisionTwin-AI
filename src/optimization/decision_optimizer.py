from dataclasses import dataclass, asdict, replace
from decimal import Decimal
from pathlib import Path
from itertools import product
import json
import math
import time

import pandas as pd

from src.simulation.business_engine import (
    validate_scenario,
)

from src.simulation.monte_carlo import (
    load_simulation_inputs,
    sample_forecast_residuals,
    simulate_monte_carlo,
    summarize_simulations,
    N_SIMULATIONS,
    RANDOM_SEED,
)


ROOT = Path(__file__).resolve().parents[2]

REPORT_DIR = ROOT / "docs/optimization"


@dataclass(frozen=True)
class OptimizationConstraints:

    min_price_pence: int = 24
    max_price_pence: int = 34
    price_step_pence: int = 1

    reorder_step: int = 25

    procurement_budget: float = 100.0
    inventory_capacity: int = 1500

    max_loss_probability_pct: float = 40.0
    min_fill_rate_pct: float = 80.0

    min_expected_profit: float = 0.0

    risk_aversion: float = 0.30


def validate_constraints(constraints):

    for name, value in asdict(constraints).items():

        if isinstance(value, bool):
            raise ValueError(f"Invalid {name}.")

        if not math.isfinite(value):
            raise ValueError(f"{name} must be finite.")

    integer_fields = [
        "min_price_pence",
        "max_price_pence",
        "price_step_pence",
        "reorder_step",
        "inventory_capacity",
    ]

    for name in integer_fields:

        if not isinstance(
            getattr(constraints, name), int
        ):
            raise ValueError(
                f"{name} must be an integer."
            )

    if constraints.min_price_pence <= 0:
        raise ValueError("Minimum price must be positive.")

    if (
        constraints.max_price_pence
        < constraints.min_price_pence
    ):
        raise ValueError("Invalid price bounds.")

    if constraints.price_step_pence <= 0:
        raise ValueError("Invalid price increment.")

    if constraints.reorder_step <= 0:
        raise ValueError("Invalid reorder increment.")

    if constraints.procurement_budget < 0:
        raise ValueError("Negative procurement budget.")

    if constraints.inventory_capacity < 0:
        raise ValueError("Negative inventory capacity.")

    if not 0 <= constraints.risk_aversion <= 1:
        raise ValueError("Risk aversion must be in [0, 1].")

    for value in [
        constraints.max_loss_probability_pct,
        constraints.min_fill_rate_pct,
    ]:

        if not 0 <= value <= 100:
            raise ValueError("Invalid probability constraint.")


def generate_candidates(
    baseline,
    constraints,
    extra_orders=(),
):

    validate_constraints(constraints)
    validate_scenario(baseline)

    capacity_limit = (
        constraints.inventory_capacity
        - baseline.opening_inventory
    )

    if capacity_limit < 0:
        return []

    if baseline.unit_cost > 0:

        budget_limit = int(
            Decimal(str(constraints.procurement_budget))
            / Decimal(str(baseline.unit_cost))
        )

    else:
        budget_limit = capacity_limit

    max_order = min(
        capacity_limit,
        budget_limit,
    )

    prices = set(range(
        constraints.min_price_pence,
        constraints.max_price_pence + 1,
        constraints.price_step_pence,
    ))

    # Always include the upper price boundary.
    prices.add(constraints.max_price_pence)

    baseline_pence = round(
        baseline.selling_price * 100
    )

    if (
        constraints.min_price_pence
        <= baseline_pence
        <= constraints.max_price_pence
    ):
        prices.add(baseline_pence)

    orders = set(range(
        0,
        max_order + 1,
        constraints.reorder_step,
    ))

    # Include boundary and existing scenario quantities.
    orders.add(max_order)

    for quantity in [
        baseline.reorder_quantity,
        *extra_orders,
    ]:

        if 0 <= quantity <= max_order:
            orders.add(int(quantity))

    candidates = []

    for price_pence, quantity in product(
        sorted(prices),
        sorted(orders),
    ):

        scenario = replace(
            baseline,
            selling_price=price_pence / 100,
            reorder_quantity=quantity,
        )

        candidates.append(scenario)

    return candidates


def calculate_objective(summary, risk_aversion):

    return (
        (1 - risk_aversion)
        * summary["expected_profit"]
        + risk_aversion
        * summary["profit_cvar_05"]
    )


def check_constraints(
    scenario,
    summary,
    constraints,
):

    violations = []

    procurement = (
        scenario.reorder_quantity
        * scenario.unit_cost
    )

    inventory = (
        scenario.opening_inventory
        + scenario.reorder_quantity
    )

    if procurement > constraints.procurement_budget + 1e-9:
        violations.append("procurement_budget")

    if inventory > constraints.inventory_capacity:
        violations.append("inventory_capacity")

    if not (
        constraints.min_price_pence / 100
        <= scenario.selling_price
        <= constraints.max_price_pence / 100
    ):
        violations.append("selling_price")

    if (
        summary["probability_of_loss_pct"]
        > constraints.max_loss_probability_pct
    ):
        violations.append("loss_probability")

    fill_rate = summary["expected_fill_rate_pct"]

    if (
        fill_rate is None
        or fill_rate < constraints.min_fill_rate_pct
    ):
        violations.append("fill_rate")

    if (
        summary["expected_profit"]
        < constraints.min_expected_profit - 1e-9
    ):
        violations.append("expected_profit")

    return violations


def evaluate_candidate(
    scenario,
    residuals,
    constraints,
):

    simulations = simulate_monte_carlo(
        scenario,
        residuals,
    )

    summary = summarize_simulations(
        simulations
    )

    violations = check_constraints(
        scenario,
        summary,
        constraints,
    )

    return {

        "selling_price": scenario.selling_price,

        "reorder_quantity": scenario.reorder_quantity,

        "available_inventory": (
            scenario.opening_inventory
            + scenario.reorder_quantity
        ),

        "procurement_cost": (
            scenario.reorder_quantity
            * scenario.unit_cost
        ),

        **summary,

        "objective_score": calculate_objective(
            summary,
            constraints.risk_aversion,
        ),

        "feasible": len(violations) == 0,

        "constraint_violations": ", ".join(
            violations
        ),
    }


def optimize(
    baseline,
    residuals,
    constraints,
    extra_orders=(),
):

    candidates = generate_candidates(
        baseline,
        constraints,
        extra_orders=extra_orders,
    )

    if not candidates:

        return pd.DataFrame(), None

    records = []

    print(
        f"Candidate decisions: {len(candidates):,}"
    )

    for index, scenario in enumerate(
        candidates, start=1
    ):

        records.append(
            evaluate_candidate(
                scenario,
                residuals,
                constraints,
            )
        )

        if index % 50 == 0:

            print(
                f"Evaluated {index}/{len(candidates)}"
            )

    results = pd.DataFrame(records)

    results = results.sort_values(

        [
            "feasible",
            "objective_score",
            "expected_profit",
            "reorder_quantity",
            "selling_price",
        ],

        ascending=[
            False,
            False,
            False,
            True,
            True,
        ],

    ).reset_index(drop=True)

    feasible = results.loc[
        results["feasible"]
    ]

    recommendation = (
        feasible.iloc[0]
        if not feasible.empty
        else None
    )

    return results, recommendation


def serialize_record(record):

    if record is None:
        return None

    return json.loads(record.to_json())


def main():

    print("=" * 80)
    print("DECISIONTWIN AI - DECISION OPTIMIZATION")
    print("=" * 80)

    start = time.perf_counter()

    context, scenarios, historical_residuals = (
        load_simulation_inputs()
    )

    baseline = scenarios["baseline"]

    constraints = OptimizationConstraints()

    print("\nOPTIMIZATION CONSTRAINTS")

    print(
        json.dumps(
            asdict(constraints),
            indent=4,
        )
    )

    # Use identical random draws for every strategy.

    residuals = sample_forecast_residuals(
        historical_residuals,
        n_simulations=N_SIMULATIONS,
        seed=RANDOM_SEED,
    )

    baseline_result = evaluate_candidate(
        baseline,
        residuals,
        constraints,
    )

    extra_orders = [
        scenario.reorder_quantity
        for scenario in scenarios.values()
    ]

    print("\nSearching decision space...")

    results, recommendation = optimize(
        baseline,
        residuals,
        constraints,
        extra_orders=extra_orders,
    )

    REPORT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    results.to_csv(
        REPORT_DIR / "optimization_candidates.csv",
        index=False,
    )

    if results.empty:

        feasible_count = 0
        diagnostic_candidate = None
        best_expected_profit = None

    else:

        feasible_count = int(
            results["feasible"].sum()
        )

        diagnostic_candidate = serialize_record(
            results.sort_values(
                "objective_score",
                ascending=False,
            ).iloc[0]
        )

        best_expected_profit = serialize_record(
            results.sort_values(
                "expected_profit",
                ascending=False,
            ).iloc[0]
        )

    if recommendation is not None:

        status = "feasible"

    else:

        status = "no_feasible_strategy"

    elapsed = time.perf_counter() - start

    summary = {

        "forecast_context": context,

        "optimization_method": (
            "discrete_grid_search"
        ),

        "objective": (
            "risk_adjusted_expected_profit"
        ),

        "constraints": asdict(constraints),

        "status": status,

        "candidate_count": int(len(results)),

        "feasible_candidate_count": feasible_count,

        "simulations_per_candidate": N_SIMULATIONS,

        "candidate_simulation_count": (
            len(results) * N_SIMULATIONS
        ),

        "random_seed": RANDOM_SEED,

        "historical_residual_count": len(
            historical_residuals
        ),

        "baseline": baseline_result,

        "recommendation": serialize_record(
            recommendation
        ),

        "best_risk_adjusted_candidate_ignoring_soft_constraints": (
            diagnostic_candidate
        ),

        "best_expected_profit_candidate_ignoring_soft_constraints": (
            best_expected_profit
        ),

        "runtime_seconds": round(elapsed, 4),
    }

    report_path = (
        REPORT_DIR / "optimization_summary.json"
    )

    report_path.write_text(

        json.dumps(
            summary,
            indent=4,
            allow_nan=False,
        ),

        encoding="utf-8",
    )

    if not results.empty:

        print("\nTOP 10 CANDIDATES")

        display_columns = [
            "selling_price",
            "reorder_quantity",
            "expected_profit",
            "profit_cvar_05",
            "probability_of_loss_pct",
            "expected_fill_rate_pct",
            "objective_score",
            "feasible",
            "constraint_violations",
        ]

        print(
            results[display_columns]
            .head(10)
            .round(3)
            .to_string(index=False)
        )

    print("\nOPTIMIZATION RESULT")
    print("Status:", status)
    print("Candidates:", len(results))
    print("Feasible candidates:", feasible_count)

    if recommendation is not None:

        improvement = (
            recommendation["expected_profit"]
            - baseline_result["expected_profit"]
        )

        print(
            "Recommended price:",
            recommendation["selling_price"],
        )

        print(
            "Recommended reorder:",
            recommendation["reorder_quantity"],
        )

        print(
            "Expected profit improvement:",
            round(improvement, 2),
        )

    else:

        print(
            "No candidate satisfies all constraints."
        )

        print(
            "Diagnostic candidates are not recommendations."
        )

    print(f"Runtime: {elapsed:.2f}s")
    print("\nReport:", report_path)
    print("\nDecision optimization completed.")


if __name__ == "__main__":
    main()
