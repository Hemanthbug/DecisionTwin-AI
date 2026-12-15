import type { BusinessScenario } from "../types";

export interface BusinessOutcome {

  potential_sales: number;

  available_inventory: number;
  units_sold: number;
  remaining_inventory: number;
  missed_sales: number;

  revenue: number;
  cost_of_goods_sold: number;
  procurement_cash_outflow: number;

  holding_cost: number;
  fixed_cost: number;

  gross_profit: number;
  operating_profit: number;
  operating_cash_flow: number;

  ending_inventory_value: number;

  profit_margin_pct: number | null;
  fill_rate_pct: number | null;

  stockout: boolean;
  loss: boolean;
}

export function validateScenario(
  scenario: BusinessScenario
): void {

  for (const [name, value] of Object.entries(scenario)) {

    if (
      typeof value !== "number"
      || !Number.isFinite(value)
    ) {
      throw new Error(`${name} must be finite.`);
    }
  }

  const nonnegative = [
    scenario.baseline_weekly_sales,
    scenario.unit_cost,
    scenario.fixed_cost,
    scenario.holding_cost_per_unit,
  ];

  if (nonnegative.some(value => value < 0)) {
    throw new Error("Negative business inputs.");
  }

  for (const quantity of [
    scenario.opening_inventory,
    scenario.reorder_quantity,
  ]) {

    if (
      !Number.isSafeInteger(quantity)
      || quantity < 0
    ) {
      throw new Error("Invalid inventory quantity.");
    }
  }

  if (
    !Number.isSafeInteger(
      scenario.opening_inventory
      + scenario.reorder_quantity
    )
  ) {
    throw new Error("Inventory quantity too large.");
  }

  if (
    scenario.reference_price <= 0
    || scenario.selling_price <= 0
  ) {
    throw new Error("Prices must be positive.");
  }

  if (
    scenario.price_elasticity < -3
    || scenario.price_elasticity > 0
  ) {
    throw new Error(
      "Price elasticity must be between -3 and 0."
    );
  }
}

export function calculateOutcome(
  scenario: BusinessScenario,
  residual = 0
): BusinessOutcome {

  validateScenario(scenario);

  if (!Number.isFinite(residual)) {
    throw new Error("Invalid forecast residual.");
  }

  const referenceSales = Math.max(
    0,
    scenario.baseline_weekly_sales + residual
  );

  const priceMultiplier = Math.pow(
    scenario.selling_price / scenario.reference_price,
    scenario.price_elasticity
  );

  const demand = Math.floor(
    referenceSales * priceMultiplier + 0.5
  );

  if (!Number.isSafeInteger(demand) || demand < 0) {
    throw new Error("Invalid potential sales.");
  }

  const available =
    scenario.opening_inventory
    + scenario.reorder_quantity;

  const sold = Math.min(demand, available);

  const remaining = available - sold;

  const missed = demand - sold;

  const revenue =
    sold * scenario.selling_price;

  const cogs =
    sold * scenario.unit_cost;

  const procurement =
    scenario.reorder_quantity * scenario.unit_cost;

  const holding =
    remaining * scenario.holding_cost_per_unit;

  const grossProfit = revenue - cogs;

  const profit =
    grossProfit
    - scenario.fixed_cost
    - holding;

  const cashFlow =
    revenue
    - procurement
    - scenario.fixed_cost
    - holding;

  const inventoryValue =
    remaining * scenario.unit_cost;

  if (
    [
      revenue,
      cogs,
      procurement,
      holding,
      profit,
      cashFlow,
      inventoryValue,
    ].some(value => !Number.isFinite(value))
  ) {
    throw new Error("Invalid financial outcomes.");
  }

  return {

    potential_sales: demand,

    available_inventory: available,

    units_sold: sold,

    remaining_inventory: remaining,

    missed_sales: missed,

    revenue,

    cost_of_goods_sold: cogs,

    procurement_cash_outflow: procurement,

    holding_cost: holding,

    fixed_cost: scenario.fixed_cost,

    gross_profit: grossProfit,

    operating_profit: profit,

    operating_cash_flow: cashFlow,

    ending_inventory_value: inventoryValue,

    profit_margin_pct:
      revenue > 0
        ? profit / revenue * 100
        : null,

    fill_rate_pct:
      demand > 0
        ? sold / demand * 100
        : null,

    stockout: missed > 0,

    loss: profit < -1e-9,
  };
}
