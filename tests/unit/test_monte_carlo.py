from dataclasses import replace

import numpy as np
import pytest

from src.simulation.business_engine import (
    BusinessScenario,
    simulate_business,
)

from src.simulation.monte_carlo import (
    sample_forecast_residuals,
    simulate_monte_carlo,
    summarize_simulations,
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


def test_reproducible_sampling():

    residuals = [-20, -10, 0, 10, 20]

    first = sample_forecast_residuals(
        residuals,
        n_simulations=1000,
        seed=42,
    )

    second = sample_forecast_residuals(
        residuals,
        n_simulations=1000,
        seed=42,
    )

    np.testing.assert_array_equal(
        first, second
    )


def test_sampling_uses_historical_values():

    residuals = [-10, 0, 20]

    sampled = sample_forecast_residuals(
        residuals,
        n_simulations=100,
    )

    assert set(sampled).issubset(
        set(residuals)
    )


def test_deterministic_parity(scenario):

    deterministic = simulate_business(
        scenario
    )

    simulations = simulate_monte_carlo(
        scenario,
        np.zeros(100),
    )

    assert (
        simulations["units_sold"]
        == deterministic.units_sold
    ).all()

    np.testing.assert_allclose(

        simulations["operating_profit"],

        deterministic.operating_profit,
    )

    np.testing.assert_allclose(

        simulations["operating_cash_flow"],

        deterministic.operating_cash_flow,
    )


def test_negative_sales_are_clipped(scenario):

    simulations = simulate_monte_carlo(
        scenario,
        [-200, -100, -50],
    )

    assert simulations[
        "potential_sales"
    ].tolist() == [0, 0, 50]


def test_inventory_reconciliation(scenario):

    simulations = simulate_monte_carlo(
        scenario,
        [-50, 0, 50],
    )

    assert (
        simulations["units_sold"]
        + simulations["remaining_inventory"]
        == simulations["available_inventory"]
    ).all()

    assert (
        simulations["units_sold"]
        + simulations["missed_sales"]
        == simulations["potential_sales"]
    ).all()


def test_probability_metrics(scenario):

    simulations = simulate_monte_carlo(
        scenario,
        [-100, 0],
    )

    summary = summarize_simulations(
        simulations
    )

    assert summary[
        "probability_of_loss_pct"
    ] == 50

    assert summary[
        "stockout_probability_pct"
    ] == 50

    assert summary[
        "expected_profit"
    ] == 170

    assert summary[
        "profit_cvar_05"
    ] == -90


def test_price_adjustment(scenario):

    modified = replace(
        scenario,
        selling_price=20,
    )

    simulations = simulate_monte_carlo(
        modified,
        [0, 20],
    )

    assert simulations[
        "potential_sales"
    ].tolist() == [50, 60]


def test_invalid_residuals(scenario):

    with pytest.raises(ValueError):

        simulate_monte_carlo(
            scenario,
            [0, np.nan],
        )


def test_zero_demand_fill_rate(scenario):

    simulations = simulate_monte_carlo(
        scenario,
        [-100, -200],
    )

    summary = summarize_simulations(
        simulations
    )

    assert summary[
        "expected_fill_rate_pct"
    ] is None

    assert summary[
        "stockout_probability_pct"
    ] == 0
