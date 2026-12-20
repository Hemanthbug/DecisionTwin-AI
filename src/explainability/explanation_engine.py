from dataclasses import asdict, replace
from pathlib import Path
import json

import pandas as pd

from src.optimization.decision_optimizer import (
    OptimizationConstraints,
    optimize,
    evaluate_candidate,
    serialize_record,
)

from src.simulation.monte_carlo import (
    load_simulation_inputs,
    sample_forecast_residuals,
)


ROOT = Path(__file__).resolve().parents[2]

OPTIMIZATION_DIR = ROOT / "docs/optimization"
REPORT_DIR = ROOT / "docs/explainability"


def explain_constraints(candidate, constraints):
    """Explain the numerical gap for every constraint."""

    price = candidate["selling_price"]

    fill_rate = candidate["expected_fill_rate_pct"]

    checks = [

        {
            "constraint": "procurement_budget",
            "actual": candidate["procurement_cost"],
            "limit": constraints.procurement_budget,
            "direction": "maximum",
            "unit": "USD",
        },

        {
            "constraint": "inventory_capacity",
            "actual": candidate["available_inventory"],
            "limit": constraints.inventory_capacity,
            "direction": "maximum",
            "unit": "units",
        },

        {
            "constraint": "minimum_selling_price",
            "actual": price,
            "limit": constraints.min_price_pence / 100,
            "direction": "minimum",
            "unit": "USD",
        },

        {
            "constraint": "maximum_selling_price",
            "actual": price,
            "limit": constraints.max_price_pence / 100,
            "direction": "maximum",
            "unit": "USD",
        },

        {
            "constraint": "loss_probability",
            "actual": candidate["probability_of_loss_pct"],
            "limit": constraints.max_loss_probability_pct,
            "direction": "maximum",
            "unit": "percentage_points",
        },

        {
            "constraint": "fill_rate",
            "actual": fill_rate,
            "limit": constraints.min_fill_rate_pct,
            "direction": "minimum",
            "unit": "percentage_points",
        },

        {
            "constraint": "expected_profit",
            "actual": candidate["expected_profit"],
            "limit": constraints.min_expected_profit,
            "direction": "minimum",
            "unit": "USD",
        },
    ]

    for check in checks:

        actual = check["actual"]
        limit = check["limit"]

        if actual is None or pd.isna(actual):

            check["actual"] = None
            check["satisfied"] = False
            check["violation_gap"] = None

            continue

        actual = float(actual)
        limit = float(limit)

        if check["direction"] == "maximum":

            gap = max(0.0, actual - limit)

        else:

            gap = max(0.0, limit - actual)

        tolerance = (
            1e-9
            if check["constraint"] in [
                "procurement_budget",
                "expected_profit",
            ]
            else 0
        )

        check["satisfied"] = gap <= tolerance

        check["violation_gap"] = (
            0.0 if gap <= tolerance else gap
        )

    return checks


def summarize_constraint_failures(candidates):
    """Count constraint violations across the search grid."""

    counts = {}

    if candidates.empty:
        return []

    violations = (
        candidates["constraint_violations"]
        .fillna("")
        .astype(str)
    )

    for entry in violations:

        names = {
            name.strip()
            for name in entry.split(",")
            if name.strip()
        }

        for name in names:

            counts[name] = counts.get(name, 0) + 1

    records = []

    for name, count in counts.items():

        records.append({

            "constraint": name,

            "violating_candidates": count,

            "passing_candidates": (
                len(candidates) - count
            ),

            "violation_pct": (
                count / len(candidates) * 100
            ),
        })

    return sorted(
        records,
        key=lambda item: (
            -item["violating_candidates"],
            item["constraint"],
        ),
    )


def calculate_improvements(baseline, candidate):

    return {

        "expected_profit_change": (
            candidate["expected_profit"]
            - baseline["expected_profit"]
        ),

        "loss_probability_reduction_pp": (
            baseline["probability_of_loss_pct"]
            - candidate["probability_of_loss_pct"]
        ),

        "stockout_probability_reduction_pp": (
            baseline["stockout_probability_pct"]
            - candidate["stockout_probability_pct"]
        ),

        "cvar_improvement": (
            candidate["profit_cvar_05"]
            - baseline["profit_cvar_05"]
        ),

        "procurement_cost_change": (
            candidate["procurement_cost"]
            - baseline["procurement_cost"]
        ),
    }


def generate_explanation(summary, constraints):
    """Generate explanations from calculated evidence."""

    recommendation = summary["recommendation"]

    if recommendation is not None:

        candidate = recommendation
        status = "feasible"

        headline = (
            "A strategy satisfies all modeled constraints."
        )

    else:

        candidate = summary[
            "best_risk_adjusted_candidate_ignoring_soft_constraints"
        ]

        status = "no_feasible_strategy"

        headline = (
            "No evaluated strategy satisfies all constraints."
        )

    if candidate is None:

        return {
            "status": status,
            "headline": headline,
            "candidate": None,
            "is_recommendation": False,
            "constraint_checks": [],
            "improvements": None,
            "messages": [
                "No candidate is available within "
                "the current search limits."
            ],
        }

    checks = explain_constraints(
        candidate, constraints
    )

    improvements = calculate_improvements(
        summary["baseline"],
        candidate,
    )

    messages = [

        (
            f"The evaluated candidate uses a selling price "
            f"of USD {candidate['selling_price']:.2f} "
            f"and a reorder quantity of "
            f"{candidate['reorder_quantity']} units."
        ),

        (
            f"Expected weekly operating profit is "
            f"USD {candidate['expected_profit']:.2f}."
        ),

        (
            f"The expected profit change relative to "
            f"baseline is USD "
            f"{improvements['expected_profit_change']:.2f}."
        ),

        (
            f"The modeled probability of loss is "
            f"{candidate['probability_of_loss_pct']:.2f}%."
        ),

        (
            f"The average profit in the worst 5% "
            f"of simulated outcomes is "
            f"USD {candidate['profit_cvar_05']:.2f}."
        ),
    ]

    for check in checks:

        if check["satisfied"]:
            continue

        gap = check["violation_gap"]

        if gap is None:

            messages.append(
                f"{check['constraint']} is undefined."
            )

        else:

            messages.append(

                f"Constraint {check['constraint']} "
                f"is violated by {gap:.2f} "
                f"{check['unit']}."
            )

    if recommendation is None:

        messages.append(
            "This candidate is diagnostic only. "
            "It must not be presented as a feasible "
            "business recommendation."
        )

    return {

        "status": status,

        "headline": headline,

        "candidate": candidate,

        "is_recommendation": recommendation is not None,

        "constraint_checks": checks,

        "improvements": improvements,

        "messages": messages,
    }


def fixed_cost_sensitivity(
    baseline,
    sampled_residuals,
    constraints,
    extra_orders=(),
    cost_levels=None,
):
    """Reoptimize while changing only fixed expenses."""

    if cost_levels is None:

        cost_levels = sorted({

            round(baseline.fixed_cost * fraction, 2)

            for fraction in [
                1.0, 0.75, 0.50, 0.25, 0.0
            ]

        }, reverse=True)

    records = []

    for fixed_cost in cost_levels:

        modified = replace(
            baseline,
            fixed_cost=float(fixed_cost),
        )

        results, recommendation = optimize(

            modified,

            sampled_residuals,

            constraints,

            extra_orders=extra_orders,
        )

        if results.empty:

            feasible_count = 0
            highest_profit = None
            maximum_fill_rate = None

        else:

            feasible_count = int(
                results["feasible"].sum()
            )

            highest_profit = float(
                results["expected_profit"].max()
            )

            fill = (
                results["expected_fill_rate_pct"]
                .dropna()
            )

            maximum_fill_rate = (
                float(fill.max())
                if not fill.empty else None
            )

        records.append({

            "fixed_cost": float(fixed_cost),

            "fixed_cost_reduction": (
                baseline.fixed_cost - fixed_cost
            ),

            "candidate_count": int(len(results)),

            "feasible_candidate_count": feasible_count,

            "status": (
                "feasible"
                if recommendation is not None
                else "no_feasible_strategy"
            ),

            "maximum_expected_profit": highest_profit,

            "maximum_fill_rate_pct": maximum_fill_rate,

            "recommendation": serialize_record(
                recommendation
            ),
        })

    return records


def main():

    print("=" * 72)
    print("DECISIONTWIN AI - EXPLAINABILITY ENGINE")
    print("=" * 72)

    print("\n[1/5] Loading optimization evidence...")

    summary = json.loads(

        (
            OPTIMIZATION_DIR
            / "optimization_summary.json"
        ).read_text()
    )

    candidates = pd.read_csv(

        OPTIMIZATION_DIR
        / "optimization_candidates.csv"
    )

    if len(candidates) != summary["candidate_count"]:

        raise ValueError(
            "Optimization candidate count mismatch."
        )

    constraints = OptimizationConstraints(
        **summary["constraints"]
    )

    print("\n[2/5] Generating decision explanation...")

    explanation = generate_explanation(
        summary,
        constraints,
    )

    print(explanation["headline"])

    for message in explanation["messages"]:
        print("-", message)

    print("\n[3/5] Analyzing constraint failures...")

    failures = summarize_constraint_failures(
        candidates
    )

    print(
        pd.DataFrame(failures)
        .round(2)
        .to_string(index=False)
    )

    print("\n[4/5] Running fixed-cost counterfactuals...")

    context, scenarios, historical_residuals = (
        load_simulation_inputs()
    )

    baseline = scenarios["baseline"]

    if context != summary["forecast_context"]:

        raise ValueError(
            "Optimization forecast context mismatch."
        )

    sampled_residuals = sample_forecast_residuals(

        historical_residuals,

        n_simulations=summary[
            "simulations_per_candidate"
        ],

        seed=summary["random_seed"],
    )

    # Confirm current simulation inputs still reproduce
    # the baseline optimization evidence.

    reproduced = evaluate_candidate(
        baseline,
        sampled_residuals,
        constraints,
    )

    for metric in [
        "expected_profit",
        "probability_of_loss_pct",
        "expected_fill_rate_pct",
        "objective_score",
    ]:

        old = summary["baseline"][metric]
        new = reproduced[metric]

        if old is None or new is None:

            if old != new:
                raise ValueError(
                    f"Baseline mismatch: {metric}"
                )

        elif abs(old - new) > 1e-6:

            raise ValueError(
                f"Baseline mismatch: {metric}"
            )

    extra_orders = [

        scenario.reorder_quantity

        for scenario in scenarios.values()
    ]

    sensitivity = fixed_cost_sensitivity(

        baseline,

        sampled_residuals,

        constraints,

        extra_orders=extra_orders,
    )

    print("\nFIXED-COST SENSITIVITY RESULTS")

    sensitivity_table = pd.DataFrame(
        sensitivity
    )

    print(

        sensitivity_table[[
            "fixed_cost",
            "fixed_cost_reduction",
            "candidate_count",
            "feasible_candidate_count",
            "maximum_expected_profit",
            "maximum_fill_rate_pct",
            "status",
        ]]
        .round(2)
        .to_string(index=False)
    )

    feasible_levels = [

        item for item in sensitivity

        if item["status"] == "feasible"
    ]

    highest_tested_feasible_cost = (

        max(
            feasible_levels,
            key=lambda item: item["fixed_cost"],
        )

        if feasible_levels else None
    )

    print("\n[5/5] Saving explanation reports...")

    REPORT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    report = {

        "forecast_context": context,

        "explanation_method": (
            "rule_based_and_counterfactual"
        ),

        "constraints": asdict(constraints),

        "decision_explanation": explanation,

        "constraint_failure_analysis": failures,

        "fixed_cost_sensitivity": sensitivity,

        "highest_tested_feasible_fixed_cost": (
            highest_tested_feasible_cost
        ),

        "limitations": [

            "Historical recorded sales are a proxy "
            "for potential demand.",

            "Price elasticity, operating costs and "
            "inventory levels are business assumptions.",

            "Historical forecast errors may not represent "
            "future trading conditions.",

            "Optimization is limited to the evaluated "
            "price and inventory grid.",

            "Counterfactual results are conditional "
            "simulations, not verified real-world effects.",

            "The highest tested feasible fixed cost "
            "is not an exact feasibility threshold.",
        ],
    }

    report_path = (
        REPORT_DIR / "decision_explanation.json"
    )

    report_path.write_text(

        json.dumps(
            report,
            indent=4,
            allow_nan=False,
        ),

        encoding="utf-8",
    )

    pd.DataFrame(failures).to_csv(

        REPORT_DIR / "constraint_failures.csv",

        index=False,
    )

    sensitivity_table.drop(

        columns=["recommendation"]

    ).to_csv(

        REPORT_DIR / "fixed_cost_sensitivity.csv",

        index=False,
    )

    print("\nCOUNTERFACTUAL CONCLUSION")

    if highest_tested_feasible_cost is not None:

        print(

            "Highest tested feasible fixed cost: USD",

            highest_tested_feasible_cost["fixed_cost"],
        )

        print(
            "This is a hypothetical scenario, "
            "not evidence that the cost reduction "
            "is operationally achievable."
        )

    else:

        print(
            "None of the tested fixed-cost levels "
            "produces a feasible strategy."
        )

        print(
            "Other business assumptions or constraints "
            "would need investigation."
        )

    print("\nReport:", report_path)

    print("\nExplainability analysis completed.")


if __name__ == "__main__":
    main()
