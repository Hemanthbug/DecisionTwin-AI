import type {
  BusinessScenario,
  BootstrapEntry,
  OptimizationConstraints,
  CandidateResult,
} from "../types";

import { optimize } from "./optimizer";

export interface ConstraintCheck {
  name: string;
  actual: number | null;
  limit: number;
  direction: "minimum" | "maximum";
  unit: string;
  satisfied: boolean;
  gap: number | null;
}

export function explainConstraints(
  candidate: CandidateResult,
  limits: OptimizationConstraints
): ConstraintCheck[] {

  const definitions: Omit<
    ConstraintCheck, "satisfied" | "gap"
  >[] = [
    {
      name: "Procurement budget",
      actual: candidate.procurement_cost,
      limit: limits.procurement_budget,
      direction: "maximum",
      unit: "GBP",
    },
    {
      name: "Inventory capacity",
      actual: candidate.available_inventory,
      limit: limits.inventory_capacity,
      direction: "maximum",
      unit: "units",
    },
    {
      name: "Minimum selling price",
      actual: candidate.selling_price,
      limit: limits.min_price_pence / 100,
      direction: "minimum",
      unit: "GBP",
    },
    {
      name: "Maximum selling price",
      actual: candidate.selling_price,
      limit: limits.max_price_pence / 100,
      direction: "maximum",
      unit: "GBP",
    },
    {
      name: "Probability of loss",
      actual: candidate.probability_of_loss_pct,
      limit: limits.max_loss_probability_pct,
      direction: "maximum",
      unit: "percentage points",
    },
    {
      name: "Expected fill rate",
      actual: candidate.expected_fill_rate_pct,
      limit: limits.min_fill_rate_pct,
      direction: "minimum",
      unit: "percentage points",
    },
    {
      name: "Expected operating profit",
      actual: candidate.expected_profit,
      limit: limits.min_expected_profit,
      direction: "minimum",
      unit: "GBP",
    },
  ];

  return definitions.map(item => {

    if (item.actual === null) {
      return {
        ...item,
        satisfied: false,
        gap: null,
      };
    }

    const gap = Math.max(
      0,
      item.direction === "maximum"
        ? item.actual - item.limit
        : item.limit - item.actual
    );

    const tolerance = [
      "Procurement budget",
      "Expected operating profit",
    ].includes(item.name) ? 1e-9 : 0;

    return {
      ...item,
      satisfied: gap <= tolerance,
      gap: gap <= tolerance ? 0 : gap,
    };
  });
}

export interface SensitivityResult {
  fixed_cost: number;
  candidate_count: number;
  feasible_count: number;
  maximum_expected_profit: number | null;
  maximum_fill_rate_pct: number | null;
}

export function fixedCostSensitivity(
  scenario: BusinessScenario,
  bootstrap: BootstrapEntry[],
  constraints: OptimizationConstraints,
  extraOrders: number[] = []
): SensitivityResult[] {

  const levels = [...new Set(
    [1, 0.75, 0.5, 0.25, 0].map(
      fraction =>
        Math.round(
          scenario.fixed_cost * fraction * 100
        ) / 100
    )
  )];

  return levels.map(fixedCost => {

    const result = optimize(
      {
        ...scenario,
        fixed_cost: fixedCost,
      },
      bootstrap,
      constraints,
      extraOrders
    );

    const profits = result.candidates.map(
      item => item.expected_profit
    );

    const fillRates = result.candidates
      .map(item => item.expected_fill_rate_pct)
      .filter((value): value is number =>
        value !== null
      );

    return {
      fixed_cost: fixedCost,

      candidate_count: result.candidate_count,

      feasible_count:
        result.feasible_candidate_count,

      maximum_expected_profit:
        profits.length
          ? Math.max(...profits)
          : null,

      maximum_fill_rate_pct:
        fillRates.length
          ? Math.max(...fillRates)
          : null,
    };
  });
}
