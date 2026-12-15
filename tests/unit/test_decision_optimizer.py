from dataclasses import replace

import numpy as np
import pytest

from src.simulation.business_engine import (
    BusinessScenario,
)

from src.optimization.decision_optimizer import (
    OptimizationConstraints,
    validate_constraints,
    generate_candidates,
    calculate_objective,
    check_constraints,
    evaluate_candidate,
    optimize,
)


@pytest.fixture
def scenario():

    return BusinessScenario(
        baseline_weekly_sales=100,
        reference_price=10,
        selling_price=10,
        unit_cost=4,
        opening_inventory=60,
        reorder_quantity=20,
        fixed_cost=50,
        holding_cost_per_unit=0.5,
        price_elasticity=-1,
    )


@pytest.fixture
def constraints():

    return OptimizationConstraints(
        min_price_pence=900,
        max_price_pence=1100,
        price_step_pence=100,
        reorder_step=10,
        procurement_budget=200,
        inventory_capacity=120,
        max_loss_probability_pct=100,
        min_fill_rate_pct=0,
        min_expected_profit=0,
        risk_aversion=0.3,
    )


def test_budget_constraint(scenario, constraints):

    candidates = generate_candidates(
        scenario, constraints
    )

    assert candidates

    assert all(
        candidate.reorder_quantity
        * candidate.unit_cost
        <= constraints.procurement_budget
        for candidate in candidates
    )


def test_inventory_capacity(scenario, constraints):

    limits = replace(
        constraints,
        inventory_capacity=90,
    )

    candidates = generate_candidates(
        scenario, limits
    )

    assert candidates

    assert all(
        candidate.opening_inventory
        + candidate.reorder_quantity
        <= 90
        for candidate in candidates
    )


def test_price_bounds(scenario, constraints):

    candidates = generate_candidates(
        scenario, constraints
    )

    assert {
        candidate.selling_price
        for candidate in candidates
    } == {9.0, 10.0, 11.0}


def test_baseline_in_search(scenario, constraints):

    candidates = generate_candidates(
        scenario, constraints
    )

    assert scenario in candidates


def test_objective_function():

    summary = {
        "expected_profit": 100,
        "profit_cvar_05": -50,
    }

    assert calculate_objective(
        summary, 0
    ) == 100

    assert calculate_objective(
        summary, 1
    ) == -50

    assert calculate_objective(
        summary, 0.5
    ) == 25


def test_constraint_violations(
    scenario, constraints
):

    limits = replace(
        constraints,
        max_loss_probability_pct=20,
        min_fill_rate_pct=90,
    )

    summary = {
        "expected_profit": -10,
        "probability_of_loss_pct": 50,
        "expected_fill_rate_pct": 75,
    }

    violations = check_constraints(
        scenario, summary, limits
    )

    assert "expected_profit" in violations
    assert "loss_probability" in violations
    assert "fill_rate" in violations


def test_optimizer_selects_best_feasible(
    scenario, constraints
):

    results, recommendation = optimize(
        scenario,
        np.zeros(100),
        constraints,
    )

    assert recommendation is not None

    assert bool(recommendation["feasible"])

    feasible = results[results["feasible"]]

    assert recommendation[
        "objective_score"
    ] == pytest.approx(
        feasible["objective_score"].max()
    )


def test_no_feasible_strategy(
    scenario, constraints
):

    impossible = replace(
        constraints,
        min_expected_profit=1000000,
    )

    results, recommendation = optimize(
        scenario,
        np.zeros(100),
        impossible,
    )

    assert not results.empty
    assert not results["feasible"].any()
    assert recommendation is None


def test_no_capacity_for_candidates(
    scenario, constraints
):

    impossible = replace(
        constraints,
        inventory_capacity=10,
    )

    results, recommendation = optimize(
        scenario,
        np.zeros(100),
        impossible,
    )

    assert results.empty
    assert recommendation is None


def test_invalid_risk_aversion(constraints):

    invalid = replace(
        constraints,
        risk_aversion=1.5,
    )

    with pytest.raises(ValueError):

        validate_constraints(invalid)


def test_simulation_reproducibility(
    scenario, constraints
):

    residuals = np.array(
        [-50, 0, 50, 100],
        dtype=float,
    )

    first = evaluate_candidate(
        scenario, residuals, constraints
    )

    second = evaluate_candidate(
        scenario, residuals, constraints
    )

    assert first == second
