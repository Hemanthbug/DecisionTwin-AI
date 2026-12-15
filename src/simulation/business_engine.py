from dataclasses import dataclass, asdict, replace
from pathlib import Path
from numbers import Integral
import json
import math

import pandas as pd


ROOT = Path(__file__).resolve().parents[2]

PANEL_PATH = (
    ROOT / "data/processed/daily_product_panel.parquet"
)

REPORT_DIR = ROOT / "docs/simulation"


@dataclass(frozen=True)
class ForecastContext:

    product_id: str
    as_of_date: str
    forecast_start: str
    forecast_end: str
    baseline_weekly_sales: float
    reference_price: float


@dataclass(frozen=True)
class BusinessScenario:

    baseline_weekly_sales: float
    reference_price: float
    selling_price: float

    unit_cost: float

    opening_inventory: int
    reorder_quantity: int

    fixed_cost: float
    holding_cost_per_unit: float

    price_elasticity: float = -1.0


@dataclass(frozen=True)
class BusinessOutcome:

    baseline_weekly_sales: float
    adjusted_potential_sales: int

    available_inventory: int
    units_sold: int
    remaining_inventory: int
    missed_sales: int

    revenue: float
    cost_of_goods_sold: float
    procurement_cash_outflow: float
    holding_cost: float
    fixed_cost: float

    gross_profit: float
    operating_profit: float
    operating_cash_flow: float

    profit_margin_pct: float | None
    fill_rate_pct: float | None

    ending_inventory_value: float
    stockout: bool


def validate_scenario(scenario):
    """Validate business inputs before simulation."""

    for name, value in asdict(scenario).items():

        if isinstance(value, bool):
            raise ValueError(f"{name} cannot be boolean.")

        if not math.isfinite(value):
            raise ValueError(f"{name} must be finite.")

    for name in [
        "opening_inventory",
        "reorder_quantity",
    ]:

        value = getattr(scenario, name)

        if not isinstance(value, Integral):
            raise ValueError(
                f"{name} must be an integer."
            )

        if value < 0:
            raise ValueError(
                f"{name} cannot be negative."
            )

    nonnegative_fields = [
        "baseline_weekly_sales",
        "unit_cost",
        "fixed_cost",
        "holding_cost_per_unit",
    ]

    for name in nonnegative_fields:

        if getattr(scenario, name) < 0:
            raise ValueError(
                f"{name} cannot be negative."
            )

    if scenario.reference_price <= 0:
        raise ValueError(
            "Reference price must be positive."
        )

    if scenario.selling_price <= 0:
        raise ValueError(
            "Selling price must be positive."
        )

    if not -3 <= scenario.price_elasticity <= 0:
        raise ValueError(
            "Price elasticity must be between -3 and 0."
        )


def calculate_price_adjusted_sales(scenario):

    validate_scenario(scenario)

    price_ratio = (
        scenario.selling_price
        / scenario.reference_price
    )

    adjusted_sales = (
        scenario.baseline_weekly_sales
        * price_ratio ** scenario.price_elasticity
    )

    if not math.isfinite(adjusted_sales):
        raise ValueError(
            "Invalid price-adjusted sales estimate."
        )

    # Round to the nearest whole unit.
    return max(
        0,
        math.floor(adjusted_sales + 0.5),
    )


def simulate_business(scenario):
    """Evaluate one deterministic weekly scenario."""

    demand = calculate_price_adjusted_sales(
        scenario
    )

    available_inventory = (
        scenario.opening_inventory
        + scenario.reorder_quantity
    )

    units_sold = min(
        demand,
        available_inventory,
    )

    remaining_inventory = (
        available_inventory - units_sold
    )

    missed_sales = max(
        0,
        demand - available_inventory,
    )

    revenue = (
        units_sold * scenario.selling_price
    )

    cogs = (
        units_sold * scenario.unit_cost
    )

    procurement_cash_outflow = (
        scenario.reorder_quantity
        * scenario.unit_cost
    )

    holding_cost = (
        remaining_inventory
        * scenario.holding_cost_per_unit
    )

    gross_profit = revenue - cogs

    operating_profit = (
        gross_profit
        - scenario.fixed_cost
        - holding_cost
    )

    # Opening inventory was purchased previously.
    # Assume sales are collected and costs paid
    # during this planning period.

    operating_cash_flow = (
        revenue
        - procurement_cash_outflow
        - scenario.fixed_cost
        - holding_cost
    )

    profit_margin = (
        operating_profit / revenue * 100
        if revenue > 0 else None
    )

    fill_rate = (
        units_sold / demand * 100
        if demand > 0 else None
    )

    ending_inventory_value = (
        remaining_inventory * scenario.unit_cost
    )

    return BusinessOutcome(

        baseline_weekly_sales=(
            scenario.baseline_weekly_sales
        ),

        adjusted_potential_sales=demand,

        available_inventory=available_inventory,
        units_sold=units_sold,
        remaining_inventory=remaining_inventory,
        missed_sales=missed_sales,

        revenue=revenue,
        cost_of_goods_sold=cogs,

        procurement_cash_outflow=(
            procurement_cash_outflow
        ),

        holding_cost=holding_cost,
        fixed_cost=scenario.fixed_cost,

        gross_profit=gross_profit,
        operating_profit=operating_profit,

        operating_cash_flow=operating_cash_flow,

        profit_margin_pct=profit_margin,
        fill_rate_pct=fill_rate,

        ending_inventory_value=(
            ending_inventory_value
        ),

        stockout=missed_sales > 0,
    )


def build_forecast_context(
    panel,
    product_id,
    as_of_date,
):
    """Use observations available on or before cutoff."""

    cutoff = pd.Timestamp(as_of_date).normalize()

    data = panel.copy()

    data["sales_date"] = pd.to_datetime(
        data["sales_date"]
    )

    history = data.loc[
        (data["product_id"].astype(str) == str(product_id))
        & (data["sales_date"] <= cutoff)
    ].sort_values("sales_date")

    if history.empty:
        raise ValueError(
            f"No history for product {product_id}."
        )

    recent = history.tail(28)

    expected_dates = pd.date_range(
        end=cutoff,
        periods=28,
        freq="D",
    )

    if list(recent["sales_date"]) != list(expected_dates):
        raise ValueError(
            "Expected 28 complete consecutive days."
        )

    sales = recent["gross_units_sold"]

    if (
        sales.isna().any()
        or not sales.map(math.isfinite).all()
        or (sales < 0).any()
    ):
        raise ValueError("Invalid historical sales.")

    weekly_forecast = float(
        sales.mean() * 7
    )

    price_history = history[
        "weighted_average_selling_price"
    ].dropna()

    if price_history.empty:
        raise ValueError(
            "No historical selling price available."
        )

    reference_price = round(
        float(price_history.iloc[-1]),
        2,
    )

    if (
        not math.isfinite(reference_price)
        or reference_price <= 0
    ):
        raise ValueError(
            "Invalid historical reference price."
        )

    return ForecastContext(
        product_id=str(product_id),
        as_of_date=str(cutoff.date()),

        forecast_start=str(
            (cutoff + pd.Timedelta(days=1)).date()
        ),

        forecast_end=str(
            (cutoff + pd.Timedelta(days=7)).date()
        ),

        baseline_weekly_sales=weekly_forecast,
        reference_price=reference_price,
    )


def compare_scenarios(base_scenario):

    scenarios = {

        "baseline": base_scenario,

        "price_increase_10_pct": replace(
            base_scenario,
            selling_price=round(
                base_scenario.selling_price * 1.10,
                2,
            ),
        ),

        "price_decrease_10_pct": replace(
            base_scenario,
            selling_price=round(
                base_scenario.selling_price * 0.90,
                2,
            ),
        ),

        "increase_reorder_25_pct": replace(
            base_scenario,
            reorder_quantity=math.ceil(
                base_scenario.reorder_quantity * 1.25
            ),
        ),

        "decrease_reorder_25_pct": replace(
            base_scenario,
            reorder_quantity=math.floor(
                base_scenario.reorder_quantity * 0.75
            ),
        ),
    }

    results = {}

    for name, scenario in scenarios.items():

        results[name] = {
            "inputs": asdict(scenario),
            "outcome": asdict(
                simulate_business(scenario)
            ),
        }

    return results


def main():

    print("=" * 80)
    print("DECISIONTWIN AI - DIGITAL TWIN ENGINE")
    print("=" * 80)

    if not PANEL_PATH.exists():
        raise FileNotFoundError(PANEL_PATH)

    panel = pd.read_parquet(PANEL_PATH)

    # Historical demonstration, not a live forecast.
    product_id = "84077"

    context = build_forecast_context(
        panel,
        product_id=product_id,
        as_of_date="2011-11-30",
    )

    print("\nFORECAST CONTEXT")
    print(json.dumps(asdict(context), indent=4))

    expected_sales = context.baseline_weekly_sales

    # Illustrative business assumptions.
    # These values are not measured historical costs.

    scenario = BusinessScenario(

        baseline_weekly_sales=expected_sales,

        reference_price=context.reference_price,
        selling_price=context.reference_price,

        unit_cost=round(
            context.reference_price * 0.60,
            2,
        ),

        opening_inventory=math.ceil(
            expected_sales * 0.70
        ),

        reorder_quantity=math.ceil(
            expected_sales * 0.30
        ),

        fixed_cost=100.0,
        holding_cost_per_unit=0.05,

        price_elasticity=-1.0,
    )

    print("\nBUSINESS ASSUMPTIONS")
    print(json.dumps(asdict(scenario), indent=4))

    results = compare_scenarios(scenario)

    baseline_profit = results[
        "baseline"
    ]["outcome"]["operating_profit"]

    records = []

    for name, result in results.items():

        inputs = result["inputs"]
        outcome = result["outcome"]

        records.append({

            "scenario": name,

            "selling_price": inputs[
                "selling_price"
            ],

            "reorder_quantity": inputs[
                "reorder_quantity"
            ],

            "potential_sales": outcome[
                "adjusted_potential_sales"
            ],

            "units_sold": outcome[
                "units_sold"
            ],

            "remaining_inventory": outcome[
                "remaining_inventory"
            ],

            "missed_sales": outcome[
                "missed_sales"
            ],

            "revenue": outcome["revenue"],

            "operating_profit": outcome[
                "operating_profit"
            ],

            "profit_change": (
                outcome["operating_profit"]
                - baseline_profit
            ),

            "cash_flow": outcome[
                "operating_cash_flow"
            ],
        })

    comparison = pd.DataFrame(records)

    print("\nSCENARIO COMPARISON")

    print(
        comparison.round(2)
        .to_string(index=False)
    )

    REPORT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    comparison.to_csv(
        REPORT_DIR / "scenario_comparison.csv",
        index=False,
    )

    report = {

        "forecast_context": asdict(context),

        "scenario_assumptions": {
            "unit_cost": "60% of reference price",
            "opening_inventory": "70% of forecast",
            "reorder_quantity": "30% of forecast",
            "fixed_weekly_cost_gbp": 100,
            "holding_cost_gbp": 0.05,
            "assumed_price_elasticity": -1.0,
            "replenishment_timing": "before week starts",
            "source": "illustrative assumptions",
        },

        "scenarios": results,
    }

    report_path = (
        REPORT_DIR / "business_simulation.json"
    )

    report_path.write_text(
        json.dumps(
            report,
            indent=4,
            allow_nan=False,
        ),
        encoding="utf-8",
    )

    print("\nReport:", report_path)
    print("\nDigital twin simulation completed.")


if __name__ == "__main__":
    main()
