from dataclasses import replace

import pandas as pd
import pytest

from src.simulation.business_engine import (
    BusinessScenario,
    simulate_business,
    build_forecast_context,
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


def test_stockout_scenario(scenario):

    result = simulate_business(scenario)

    assert result.available_inventory == 80
    assert result.units_sold == 80
    assert result.missed_sales == 20
    assert result.remaining_inventory == 0

    assert result.revenue == 800
    assert result.cost_of_goods_sold == 320

    assert result.operating_profit == 430

    assert result.operating_cash_flow == 670

    assert result.fill_rate_pct == 80
    assert result.stockout is True


def test_excess_inventory(scenario):

    modified = replace(
        scenario,
        reorder_quantity=60,
    )

    result = simulate_business(modified)

    assert result.available_inventory == 120
    assert result.units_sold == 100
    assert result.remaining_inventory == 20

    assert result.holding_cost == 10

    assert result.operating_profit == 540

    assert result.ending_inventory_value == 80

    assert result.stockout is False


def test_price_elasticity(scenario):

    modified = replace(
        scenario,
        selling_price=20,
    )

    result = simulate_business(modified)

    assert result.adjusted_potential_sales == 50


def test_zero_elasticity(scenario):

    modified = replace(
        scenario,
        selling_price=20,
        price_elasticity=0,
    )

    result = simulate_business(modified)

    assert result.adjusted_potential_sales == 100


def test_zero_sales(scenario):

    modified = replace(
        scenario,
        baseline_weekly_sales=0,
    )

    result = simulate_business(modified)

    assert result.units_sold == 0
    assert result.revenue == 0

    assert result.remaining_inventory == 80
    assert result.operating_profit == -90

    assert result.profit_margin_pct is None
    assert result.fill_rate_pct is None


@pytest.mark.parametrize(
    "field, value",
    [
        ("selling_price", 0),
        ("unit_cost", -1),
        ("opening_inventory", -10),
        ("price_elasticity", 1),
    ],
)
def test_invalid_inputs(scenario, field, value):

    modified = replace(
        scenario,
        **{field: value},
    )

    with pytest.raises(ValueError):
        simulate_business(modified)


def test_forecast_uses_historical_data_only():

    panel = pd.DataFrame({

        "product_id": ["P001"] * 30,

        "sales_date": pd.date_range(
            "2011-11-01",
            periods=30,
        ),

        "gross_units_sold": (
            [10] * 28 + [9999] * 2
        ),

        "weighted_average_selling_price": (
            [5.0] * 28 + [1000.0] * 2
        ),
    })

    context = build_forecast_context(
        panel,
        product_id="P001",
        as_of_date="2011-11-28",
    )

    assert context.baseline_weekly_sales == 70

    assert context.reference_price == 5

    assert context.forecast_start == "2011-11-29"

    assert context.forecast_end == "2011-12-05"
