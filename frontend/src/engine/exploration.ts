import type { BootstrapEntry, BusinessScenario, OptimizationConstraints } from "../types";
import { calculateOutcome } from "./business";
import { evaluateCandidate, validateConstraints } from "./optimizer";

export const variables = {
  selling_price: "Selling price ($)", unit_cost: "Unit cost ($)",
  opening_inventory: "Opening inventory", reorder_quantity: "Reorder quantity",
  fixed_cost: "Fixed expenses ($)", holding_cost_per_unit: "Holding cost ($/unit)",
  price_elasticity: "Price elasticity",
};
export const metrics = {
  expected_profit: "Expected profit ($)", operating_profit: "Point profit ($)",
  revenue: "Point revenue ($)", expected_revenue: "Expected revenue ($)",
  expected_fill_rate_pct: "Fill rate (%)", probability_of_loss_pct: "Loss probability (%)",
  stockout_probability_pct: "Stockout probability (%)", expected_cash_flow: "Expected cash flow ($)",
};
export type Variable = keyof typeof variables;
export type Metric = keyof typeof metrics;
export interface Request {
  scenario: BusinessScenario;
  baseline: BusinessScenario;
  bootstrap: BootstrapEntry[];
  constraints: OptimizationConstraints;
  x: Variable;
  y: Variable | null;
}

export function range(key: Variable, current: BusinessScenario, baseline: BusinessScenario, steps: number) {
  const a = current[key], b = baseline[key];
  const integer = key === "opening_inventory" || key === "reorder_quantity";
  const elastic = key === "price_elasticity";
  const delta = Math.max(Math.abs(a), Math.abs(b),
    integer ? Math.max(steps-1,current.baseline_weekly_sales) : elastic ? 1 :
    Math.max(0.02*(steps-1),current.reference_price * (key === "fixed_cost" ? current.baseline_weekly_sales : 1))) / 2;
  const low = Math.max(elastic ? -3 : key === "selling_price" ? Math.min(a,b,0.01) : 0,
    Math.min(a,b) - delta);
  const high = Math.min(elastic ? 0 : Number.MAX_VALUE, Math.max(a,b) + delta);
  const values = Array.from({length: steps}, (_,i) => {
    const value = low + (high-low) * (i/(steps-1));
    if (integer) return Math.round(value);
    if (elastic) return Number(value.toFixed(1));
    return Math.max(key === "selling_price" ? 0.01 : 0, Number(value.toFixed(2)));
  });
  return [...new Set([...values, a, b])].filter(Number.isFinite).sort((l,r) => l-r);
}

export function explore({scenario, baseline, bootstrap, constraints, x, y}: Request) {
  validateConstraints(constraints);
  if (x === y) throw new Error("Select distinct variables.");
  function evaluate(inputs: BusinessScenario) {
    try {
      const point = calculateOutcome(inputs);
      const candidate = evaluateCandidate(inputs, bootstrap, constraints);
      return {inputs, values: {...candidate, revenue: point.revenue, operating_profit: point.operating_profit},
        status: candidate.feasible ? "Feasible" : "Infeasible", reason: candidate.constraint_violations};
    } catch (error) {
      return {inputs, values: null, status: "Invalid", reason: String(error)};
    }
  }
  const xs = range(x,scenario,baseline,y ? 5 : 31);
  const ys = y ? range(y,scenario,baseline,5) : [];
  const cells = y
    ? ys.flatMap(v => xs.map(u => evaluate({...scenario,[x]:u,[y]:v})))
    : xs.map(u => evaluate({...scenario,[x]:u}));
  return {xs,ys,cells,baseline:evaluate(baseline),current:evaluate(scenario)};
}
export type Exploration = ReturnType<typeof explore>;
