import type {
  BusinessScenario,
  BootstrapEntry,
} from "../types";

import {
  calculateOutcome,
  validateScenario,
} from "./business";

import type { BusinessOutcome } from "./business";


export interface WeightedOutcome
  extends BusinessOutcome {

  residual: number;
  count: number;
}


export interface SimulationSummary {

  simulations: number;

  expected_potential_sales: number;
  expected_units_sold: number;
  expected_revenue: number;

  expected_profit: number;
  median_profit: number;
  profit_std: number;

  profit_p05: number;
  profit_p95: number;
  profit_cvar_05: number;

  probability_of_loss_pct: number;
  stockout_probability_pct: number;

  expected_remaining_inventory: number;
  expected_missed_sales: number;

  expected_fill_rate_pct: number | null;

  expected_cash_flow: number;
}


export function weightedQuantile(
  rows: WeightedOutcome[],
  total: number,
  quantile: number
): number {

  if (
    !rows.length
    || total <= 0
    || quantile < 0
    || quantile > 1
  ) {
    throw new Error("Invalid quantile inputs.");
  }

  const sorted = [...rows].sort(
    (a, b) =>
      a.operating_profit - b.operating_profit
  );

  function valueAtRank(rank: number): number {

    let cumulative = 0;

    for (const row of sorted) {

      cumulative += row.count;

      if (rank < cumulative) {
        return row.operating_profit;
      }
    }

    throw new Error("Quantile rank out of bounds.");
  }

  // Match NumPy's default linear quantile method.

  const position = (total - 1) * quantile;

  const lower = Math.floor(position);
  const upper = Math.ceil(position);

  const lowerValue = valueAtRank(lower);
  const upperValue = valueAtRank(upper);

  return lowerValue
    + (position - lower)
    * (upperValue - lowerValue);
}


export function weightedCVaR(
  rows: WeightedOutcome[],
  total: number
): number {

  const sorted = [...rows].sort(
    (a, b) =>
      a.operating_profit - b.operating_profit
  );

  const tailCount = Math.max(
    1,
    Math.ceil(total * 0.05)
  );

  let remaining = tailCount;
  let sum = 0;

  for (const row of sorted) {

    const take = Math.min(
      remaining,
      row.count
    );

    sum += row.operating_profit * take;

    remaining -= take;

    if (remaining === 0) break;
  }

  if (remaining !== 0) {
    throw new Error("Insufficient CVaR outcomes.");
  }

  return sum / tailCount;
}


export function simulateMonteCarlo(
  scenario: BusinessScenario,
  bootstrap: BootstrapEntry[]
): {

  rows: WeightedOutcome[];
  summary: SimulationSummary;

} {

  validateScenario(scenario);

  if (!bootstrap.length) {
    throw new Error("Empty bootstrap distribution.");
  }

  let total = 0;

  const rows: WeightedOutcome[] = bootstrap.map(
    entry => {

      if (
        !Number.isFinite(entry.residual)
        || !Number.isSafeInteger(entry.count)
        || entry.count <= 0
      ) {
        throw new Error("Invalid bootstrap entry.");
      }

      total += entry.count;

      return {

        residual: entry.residual,

        count: entry.count,

        ...calculateOutcome(
          scenario,
          entry.residual
        ),
      };
    }
  );

  if (
    !Number.isSafeInteger(total)
    || total <= 0
  ) {
    throw new Error("Invalid simulation count.");
  }

  function mean(
    selector: (row: WeightedOutcome) => number
  ): number {

    return rows.reduce(

      (sum, row) =>
        sum + selector(row) * row.count,

      0

    ) / total;
  }

  const expectedProfit = mean(
    row => row.operating_profit
  );

  const profitVariance = mean(
    row => Math.pow(
      row.operating_profit - expectedProfit,
      2
    )
  );

  const potentialSales = mean(
    row => row.potential_sales
  );

  const sold = mean(
    row => row.units_sold
  );

  const summary: SimulationSummary = {

    simulations: total,

    expected_potential_sales: potentialSales,

    expected_units_sold: sold,

    expected_revenue: mean(
      row => row.revenue
    ),

    expected_profit: expectedProfit,

    median_profit: weightedQuantile(
      rows, total, 0.50
    ),

    profit_std: Math.sqrt(profitVariance),

    profit_p05: weightedQuantile(
      rows, total, 0.05
    ),

    profit_p95: weightedQuantile(
      rows, total, 0.95
    ),

    profit_cvar_05: weightedCVaR(
      rows, total
    ),

    probability_of_loss_pct: mean(
      row => row.loss ? 1 : 0
    ) * 100,

    stockout_probability_pct: mean(
      row => row.stockout ? 1 : 0
    ) * 100,

    expected_remaining_inventory: mean(
      row => row.remaining_inventory
    ),

    expected_missed_sales: mean(
      row => row.missed_sales
    ),

    expected_fill_rate_pct:

      potentialSales > 0

        ? sold / potentialSales * 100

        : null,

    expected_cash_flow: mean(
      row => row.operating_cash_flow
    ),
  };

  for (const value of Object.values(summary)) {

    if (value !== null && !Number.isFinite(value)) {
      throw new Error("Invalid simulation summary.");
    }
  }

  return { rows, summary };
}
