from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from src.simulation.business_engine import BusinessScenario

from src.optimization.decision_optimizer import (
    OptimizationConstraints,
    evaluate_candidate,
)

from src.explainability.explanation_engine import (
    explain_constraints,
    summarize_constraint_failures,
    calculate_improvements,
    generate_explanation,
    fixed_cost_sensitivity,
)


@pytest.fixture
def constraints():
    return OptimizationConstraints()


@pytest.fixture
def candidate():

    return {

        "selling_price": 0.34,

        "reorder_quantity": 300,

        "procurement_cost": 51.0,

        "available_inventory": 1048,

        "expected_profit": -5.1254,

        "profit_cvar_05": -152.4,

        "probability_of_loss_pct": 47.55,

        "stockout_probability_pct": 33.46,

        "expected_fill_rate_pct": 71.1426351224,
    }


def test_constraint_explanation(
    candidate, constraints
):

    checks = explain_constraints(
        candidate,
        constraints,
    )

    failed = {

        item["constraint"]

        for item in checks

        if not item["satisfied"]
    }

    assert failed == {

        "loss_probability",

        "fill_rate",

        "expected_profit",
    }


def test_constraint_violation_gap(
    candidate, constraints
):

    checks = {

        item["constraint"]: item

        for item in explain_constraints(
            candidate,
            constraints,
        )
    }

    assert checks[
        "loss_probability"
    ]["violation_gap"] == pytest.approx(7.55)

    assert checks[
        "expected_profit"
    ]["violation_gap"] == pytest.approx(5.1254)


def test_constraint_failure_counts():

    candidates = pd.DataFrame({

        "constraint_violations": [

            "expected_profit, fill_rate",

            "expected_profit",

            "",

            "loss_probability",
        ]
    })

    records = summarize_constraint_failures(
        candidates
    )

    counts = {

        item["constraint"]:
        item["violating_candidates"]

        for item in records
    }

    assert counts["expected_profit"] == 2

    assert counts["fill_rate"] == 1

    assert counts["loss_probability"] == 1


def test_profit_improvement(candidate):

    baseline = {

        **candidate,

        "expected_profit": -29.87292,
    }

    result = calculate_improvements(
        baseline,
        candidate,
    )

    assert result[
        "expected_profit_change"
    ] == pytest.approx(24.74752)


def test_infeasible_candidate_not_recommended(
    candidate, constraints
):

    summary = {

        "baseline": candidate,

        "recommendation": None,

        "best_risk_adjusted_candidate_ignoring_soft_constraints":
            candidate,
    }

    explanation = generate_explanation(
        summary,
        constraints,
    )

    assert explanation["status"] == (
        "no_feasible_strategy"
    )

    assert explanation["is_recommendation"] is False


def test_feasible_candidate_is_recommended(
    candidate, constraints
):

    feasible = {

        **candidate,

        "expected_profit": 20.0,

        "probability_of_loss_pct": 20.0,

        "expected_fill_rate_pct": 90.0,
    }

    summary = {

        "baseline": candidate,

        "recommendation": feasible,
    }

    explanation = generate_explanation(
        summary,
        constraints,
    )

    assert explanation["is_recommendation"] is True

    assert all(

        item["satisfied"]

        for item in explanation["constraint_checks"]
    )


def test_undefined_fill_rate(
    candidate, constraints
):

    candidate["expected_fill_rate_pct"] = None

    checks = explain_constraints(
        candidate,
        constraints,
    )

    fill = next(

        item for item in checks

        if item["constraint"] == "fill_rate"
    )

    assert fill["satisfied"] is False

    assert fill["violation_gap"] is None


def test_fixed_cost_profit_shift():

    scenario = BusinessScenario(

        baseline_weekly_sales=100,

        reference_price=10,

        selling_price=10,

        unit_cost=4,

        opening_inventory=60,

        reorder_quantity=20,

        fixed_cost=100,

        holding_cost_per_unit=0.5,
    )

    limits = OptimizationConstraints(

        min_price_pence=1000,

        max_price_pence=1000,

        inventory_capacity=120,
    )

    residuals = np.array([-100, 0, 100])

    before = evaluate_candidate(
        scenario, residuals, limits
    )

    after = evaluate_candidate(

        replace(scenario, fixed_cost=50),

        residuals,

        limits,
    )

    assert (

        after["expected_profit"]
        - before["expected_profit"]

    ) == pytest.approx(50)

    assert after["expected_fill_rate_pct"] == (
        before["expected_fill_rate_pct"]
    )


def test_counterfactual_can_restore_feasibility():

    scenario = BusinessScenario(

        baseline_weekly_sales=100,

        reference_price=10,

        selling_price=10,

        unit_cost=4,

        opening_inventory=100,

        reorder_quantity=0,

        fixed_cost=700,

        holding_cost_per_unit=0,
    )

    limits = OptimizationConstraints(

        min_price_pence=1000,

        max_price_pence=1000,

        procurement_budget=0,

        inventory_capacity=100,

        min_fill_rate_pct=100,

        max_loss_probability_pct=0,
    )

    records = fixed_cost_sensitivity(

        scenario,

        np.zeros(100),

        limits,

        cost_levels=[700, 500],
    )

    assert records[0]["status"] == (
        "no_feasible_strategy"
    )

    assert records[1]["status"] == "feasible"

    assert records[1]["recommendation"][
        "expected_profit"
    ] == pytest.approx(100)
