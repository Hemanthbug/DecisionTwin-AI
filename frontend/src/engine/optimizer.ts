import type {
  BusinessScenario,
  OptimizationConstraints,
  BootstrapEntry,
  CandidateResult,
} from "../types";

import {
  validateScenario,
} from "./business";

import {
  simulateMonteCarlo,
} from "./monteCarlo";

import type {
  SimulationSummary,
} from "./monteCarlo";


export type EvaluatedCandidate =
  CandidateResult & SimulationSummary;


export interface OptimizationResult {

  status: "feasible" | "no_feasible_strategy";

  candidate_count: number;

  feasible_candidate_count: number;

  candidates: EvaluatedCandidate[];

  recommendation: EvaluatedCandidate | null;

  best_diagnostic_candidate:
    EvaluatedCandidate | null;

  best_expected_profit_candidate:
    EvaluatedCandidate | null;
}


export function validateConstraints(
  constraints: OptimizationConstraints
): void {

  for (const [name, value] of Object.entries(
    constraints
  )) {

    if (
      typeof value !== "number"
      || !Number.isFinite(value)
    ) {
      throw new Error(`Invalid constraint: ${name}`);
    }
  }

  const integers = [

    constraints.min_price_pence,
    constraints.max_price_pence,
    constraints.price_step_pence,
    constraints.reorder_step,
    constraints.inventory_capacity,
  ];

  if (
    integers.some(value =>
      !Number.isSafeInteger(value)
    )
  ) {
    throw new Error("Invalid integer constraint.");
  }

  if (
    constraints.min_price_pence <= 0

    || constraints.max_price_pence
      < constraints.min_price_pence

    || constraints.price_step_pence <= 0

    || constraints.reorder_step <= 0

    || constraints.inventory_capacity < 0

    || constraints.procurement_budget < 0
  ) {
    throw new Error("Invalid optimization bounds.");
  }

  if (
    constraints.risk_aversion < 0
    || constraints.risk_aversion > 1
  ) {
    throw new Error(
      "Risk aversion must be between 0 and 1."
    );
  }

  for (const value of [

    constraints.max_loss_probability_pct,

    constraints.min_fill_rate_pct,

  ]) {

    if (value < 0 || value > 100) {
      throw new Error("Invalid probability constraint.");
    }
  }
}


export function generateCandidates(
  baseline: BusinessScenario,
  constraints: OptimizationConstraints,
  extraOrders: number[] = []
): BusinessScenario[] {

  validateScenario(baseline);
  validateConstraints(constraints);

  const capacityLimit =

    constraints.inventory_capacity
    - baseline.opening_inventory;

  if (capacityLimit < 0) {
    return [];
  }

  const budgetLimit =

    baseline.unit_cost > 0

      ? Math.floor(
          constraints.procurement_budget
          / baseline.unit_cost
          + 1e-9
        )

      : capacityLimit;

  const maxOrder = Math.min(
    capacityLimit,
    budgetLimit
  );

  const regularPriceCount = Math.floor(

    (
      constraints.max_price_pence
      - constraints.min_price_pence
    )

    / constraints.price_step_pence

  ) + 1;

  const regularOrderCount = Math.floor(

    maxOrder / constraints.reorder_step

  ) + 1;

  // Prevent accidentally enormous browser searches.

  if (regularPriceCount * regularOrderCount > 10000) {
    throw new Error(
      "Search grid too large. Increase the increments."
    );
  }

  const prices = new Set<number>();

  for (
    let price = constraints.min_price_pence;

    price <= constraints.max_price_pence;

    price += constraints.price_step_pence
  ) {

    prices.add(price);
  }

  prices.add(constraints.max_price_pence);

  const baselinePence = Math.round(
    baseline.selling_price * 100
  );

  if (
    baselinePence >= constraints.min_price_pence
    && baselinePence <= constraints.max_price_pence
  ) {

    prices.add(baselinePence);
  }

  const orders = new Set<number>();

  for (
    let quantity = 0;
    quantity <= maxOrder;
    quantity += constraints.reorder_step
  ) {

    orders.add(quantity);
  }

  orders.add(maxOrder);

  for (const quantity of [

    baseline.reorder_quantity,

    ...extraOrders,

  ]) {

    if (
      Number.isSafeInteger(quantity)
      && quantity >= 0
      && quantity <= maxOrder
    ) {

      orders.add(quantity);
    }
  }

  if (prices.size * orders.size > 10000) {
    throw new Error("Search grid too large.");
  }

  const candidates: BusinessScenario[] = [];

  for (const price of [...prices].sort(
    (a, b) => a - b
  )) {

    for (const quantity of [...orders].sort(
      (a, b) => a - b
    )) {

      candidates.push({

        ...baseline,

        selling_price: price / 100,

        reorder_quantity: quantity,
      });
    }
  }

  return candidates;
}


export function calculateObjective(
  summary: Pick<
    SimulationSummary,
    "expected_profit" | "profit_cvar_05"
  >,

  riskAversion: number
): number {

  return (

    (1 - riskAversion)
    * summary.expected_profit

    + riskAversion
    * summary.profit_cvar_05
  );
}


export function checkConstraints(

  scenario: BusinessScenario,

  summary: SimulationSummary,

  constraints: OptimizationConstraints

): string[] {

  const violations: string[] = [];

  const procurement =

    scenario.reorder_quantity
    * scenario.unit_cost;

  const inventory =

    scenario.opening_inventory
    + scenario.reorder_quantity;

  if (
    procurement
    > constraints.procurement_budget + 1e-9
  ) {

    violations.push("procurement_budget");
  }

  if (
    inventory > constraints.inventory_capacity
  ) {

    violations.push("inventory_capacity");
  }

  if (

    scenario.selling_price
      < constraints.min_price_pence / 100

    || scenario.selling_price
      > constraints.max_price_pence / 100

  ) {

    violations.push("selling_price");
  }

  if (

    summary.probability_of_loss_pct

    > constraints.max_loss_probability_pct

  ) {

    violations.push("loss_probability");
  }

  if (

    summary.expected_fill_rate_pct === null

    || summary.expected_fill_rate_pct
      < constraints.min_fill_rate_pct

  ) {

    violations.push("fill_rate");
  }

  if (

    summary.expected_profit

    < constraints.min_expected_profit - 1e-9

  ) {

    violations.push("expected_profit");
  }

  return violations;
}


export function evaluateCandidate(

  scenario: BusinessScenario,

  bootstrap: BootstrapEntry[],

  constraints: OptimizationConstraints

): EvaluatedCandidate {

  const { summary } = simulateMonteCarlo(

    scenario,

    bootstrap
  );

  const violations = checkConstraints(

    scenario,

    summary,

    constraints
  );

  return {

    selling_price: scenario.selling_price,

    reorder_quantity: scenario.reorder_quantity,

    available_inventory:

      scenario.opening_inventory
      + scenario.reorder_quantity,

    procurement_cost:

      scenario.reorder_quantity
      * scenario.unit_cost,

    ...summary,

    objective_score: calculateObjective(

      summary,

      constraints.risk_aversion
    ),

    feasible: violations.length === 0,

    constraint_violations: violations.join(", "),
  };
}


function compareObjective(

  a: EvaluatedCandidate,

  b: EvaluatedCandidate

): number {

  return (

    b.objective_score - a.objective_score

    || b.expected_profit - a.expected_profit

    || a.reorder_quantity - b.reorder_quantity

    || a.selling_price - b.selling_price
  );
}


export function optimize(

  baseline: BusinessScenario,

  bootstrap: BootstrapEntry[],

  constraints: OptimizationConstraints,

  extraOrders: number[] = []

): OptimizationResult {

  const candidates = generateCandidates(

    baseline,

    constraints,

    extraOrders
  );

  const results = candidates.map(

    candidate => evaluateCandidate(

      candidate,

      bootstrap,

      constraints
    )
  );

  results.sort((a, b) =>

    Number(b.feasible) - Number(a.feasible)

    || compareObjective(a, b)
  );

  const feasible = results.filter(

    candidate => candidate.feasible
  );

  const diagnostics = [...results].sort(
    compareObjective
  );

  const profitRanked = [...results].sort(

    (a, b) =>
      b.expected_profit - a.expected_profit
      || compareObjective(a, b)
  );

  return {

    status:

      feasible.length > 0

        ? "feasible"

        : "no_feasible_strategy",

    candidate_count: results.length,

    feasible_candidate_count: feasible.length,

    candidates: results,

    recommendation: feasible[0] ?? null,

    best_diagnostic_candidate:
      diagnostics[0] ?? null,

    best_expected_profit_candidate:
      profitRanked[0] ?? null,
  };
}
