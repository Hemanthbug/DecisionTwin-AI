import {
  describe,
  expect,
  it,
} from "vitest";

import demoJSON from "../../public/data/decisiontwin-demo.json";

import type {
  DemoData,
  BusinessScenario,
  OptimizationConstraints,
} from "../types";

import {
  forecastNextWeek,
} from "../engine/forecast";

import {
  calculateOutcome,
} from "../engine/business";

import {
  simulateMonteCarlo,
} from "../engine/monteCarlo";

import {
  generateCandidates,
  calculateObjective,
  evaluateCandidate,
  optimize,
} from "../engine/optimizer";


const data = demoJSON as unknown as DemoData;

const benchmark = data.benchmark;

const product = data.products.find(

  item => item.product_id === benchmark.product_id

)!;

const scenario = product.default_scenario;

const bootstrap = product.uncertainty.bootstrap;

const constraints = benchmark.constraints;


describe("Forecasting engine", () => {

  it("reproduces forecasts for all 20 products", () => {

    expect(data.products.length).toBe(20);

    for (const item of data.products) {

      expect(

        forecastNextWeek(item.history)

      ).toBeCloseTo(

        item.forecast.baseline_weekly_sales,

        8
      );
    }
  });

  it("rejects insufficient historical data", () => {

    expect(() =>

      forecastNextWeek(product.history.slice(0, 10))

    ).toThrow();
  });

  it("rejects calendar gaps", () => {

    const history = [...product.history];

    history.splice(history.length - 5, 1);

    expect(() =>

      forecastNextWeek(history)

    ).toThrow();
  });
});


describe("Deterministic business engine", () => {

  it("matches the Python baseline scenario", () => {

    const result = calculateOutcome(scenario);

    expect(result.potential_sales).toBe(1068);

    expect(result.units_sold).toBe(1068);

    expect(result.remaining_inventory).toBe(1);

    expect(result.operating_profit)
      .toBeCloseTo(28.11, 8);

    expect(result.operating_cash_flow)
      .toBeCloseTo(155.10, 8);
  });

  it("rejects invalid prices", () => {

    expect(() =>

      calculateOutcome({

        ...scenario,

        selling_price: 0,
      })

    ).toThrow();
  });

  it("preserves inventory reconciliation", () => {

    const result = calculateOutcome(
      scenario,
      500
    );

    expect(

      result.units_sold
      + result.remaining_inventory

    ).toBe(result.available_inventory);

    expect(

      result.units_sold
      + result.missed_sales

    ).toBe(result.potential_sales);
  });
});


describe("Weighted Monte Carlo engine", () => {

  it("preserves all 10,000 bootstrap draws", () => {

    const { summary } = simulateMonteCarlo(

      scenario,

      bootstrap
    );

    expect(summary.simulations).toBe(10000);
  });

  it("matches Python baseline financial metrics", () => {

    const { summary } = simulateMonteCarlo(

      scenario,

      bootstrap
    );

    expect(summary.expected_profit)
      .toBeCloseTo(
        benchmark.baseline.expected_profit,
        6
      );

    expect(summary.profit_cvar_05)
      .toBeCloseTo(
        benchmark.baseline.profit_cvar_05,
        6
      );

    expect(summary.expected_cash_flow)
      .toBeCloseTo(
        benchmark.baseline.expected_cash_flow,
        6
      );
  });

  it("matches Python probability and service metrics", () => {

    const { summary } = simulateMonteCarlo(

      scenario,

      bootstrap
    );

    expect(summary.probability_of_loss_pct)
      .toBeCloseTo(
        benchmark.baseline.probability_of_loss_pct,
        6
      );

    expect(summary.stockout_probability_pct)
      .toBeCloseTo(
        benchmark.baseline.stockout_probability_pct,
        6
      );

    expect(summary.expected_fill_rate_pct)
      .toBeCloseTo(
        benchmark.baseline.expected_fill_rate_pct!,
        6
      );
  });

  it("matches deterministic results with zero residual", () => {

    const deterministic = calculateOutcome(
      scenario
    );

    const { summary } = simulateMonteCarlo(

      scenario,

      [{ residual: 0, count: 10000 }]
    );

    expect(summary.expected_profit)
      .toBeCloseTo(
        deterministic.operating_profit,
        8
      );
  });

  it("calculates weighted percentiles and CVaR", () => {

    const example: BusinessScenario = {

      baseline_weekly_sales: 100,

      reference_price: 10,

      selling_price: 10,

      unit_cost: 4,

      opening_inventory: 60,

      reorder_quantity: 20,

      fixed_cost: 50,

      holding_cost_per_unit: 0.5,

      price_elasticity: -1,
    };

    const { summary } = simulateMonteCarlo(

      example,

      [
        { residual: -100, count: 1 },
        { residual: 0, count: 1 },
      ]
    );

    expect(summary.expected_profit)
      .toBeCloseTo(170, 8);

    expect(summary.median_profit)
      .toBeCloseTo(170, 8);

    expect(summary.profit_p05)
      .toBeCloseTo(-64, 8);

    expect(summary.profit_p95)
      .toBeCloseTo(404, 8);

    expect(summary.profit_cvar_05)
      .toBeCloseTo(-90, 8);

    expect(summary.probability_of_loss_pct)
      .toBe(50);
  });

  it("rejects invalid bootstrap frequencies", () => {

    expect(() =>

      simulateMonteCarlo(

        scenario,

        [{ residual: 0, count: -1 }]
      )

    ).toThrow();
  });
});


describe("Mathematical optimization engine", () => {

  it("reproduces the Python decision grid", () => {

    const candidates = generateCandidates(

      scenario,

      constraints,

      benchmark.reference_order_quantities
    );

    expect(candidates.length).toBe(

      benchmark.expected_candidate_count
    );
  });

  it("respects procurement budget and capacity", () => {

    const candidates = generateCandidates(

      scenario,

      constraints,

      benchmark.reference_order_quantities
    );

    for (const candidate of candidates) {

      expect(

        candidate.reorder_quantity
        * candidate.unit_cost

      ).toBeLessThanOrEqual(

        constraints.procurement_budget + 1e-9
      );

      expect(

        candidate.opening_inventory
        + candidate.reorder_quantity

      ).toBeLessThanOrEqual(

        constraints.inventory_capacity
      );
    }
  });

  it("reproduces the baseline objective score", () => {

    const result = evaluateCandidate(

      scenario,

      bootstrap,

      constraints
    );

    expect(result.objective_score)
      .toBeCloseTo(
        benchmark.baseline.objective_score,
        6
      );
  });

  it("matches the complete Python optimization benchmark", () => {

    const result = optimize(

      scenario,

      bootstrap,

      constraints,

      benchmark.reference_order_quantities
    );

    expect(result.status)
      .toBe(benchmark.expected_status);

    expect(result.candidate_count)
      .toBe(benchmark.expected_candidate_count);

    expect(result.feasible_candidate_count)
      .toBe(benchmark.expected_feasible_count);

    expect(result.recommendation).toBeNull();

    expect(

      result.best_diagnostic_candidate?.selling_price

    ).toBe(

      benchmark.best_diagnostic_candidate.selling_price
    );

    expect(

      result.best_diagnostic_candidate?.reorder_quantity

    ).toBe(

      benchmark.best_diagnostic_candidate.reorder_quantity
    );

    expect(

      result.best_diagnostic_candidate?.objective_score

    ).toBeCloseTo(

      benchmark.best_diagnostic_candidate.objective_score,

      6
    );
  });

  it("finds a feasible strategy in a controlled example", () => {

    const example: BusinessScenario = {

      baseline_weekly_sales: 100,

      reference_price: 10,

      selling_price: 10,

      unit_cost: 4,

      opening_inventory: 100,

      reorder_quantity: 0,

      fixed_cost: 50,

      holding_cost_per_unit: 0,

      price_elasticity: -1,
    };

    const limits: OptimizationConstraints = {

      ...constraints,

      min_price_pence: 1000,

      max_price_pence: 1000,

      procurement_budget: 0,

      inventory_capacity: 100,

      min_fill_rate_pct: 100,

      max_loss_probability_pct: 0,
    };

    const result = optimize(

      example,

      [{ residual: 0, count: 10000 }],

      limits
    );

    expect(result.status).toBe("feasible");

    expect(result.recommendation?.expected_profit)
      .toBeCloseTo(550, 8);
  });

  it("handles insufficient inventory capacity", () => {

    const result = optimize(

      scenario,

      bootstrap,

      {

        ...constraints,

        inventory_capacity: 0,
      }
    );

    expect(result.status)
      .toBe("no_feasible_strategy");

    expect(result.candidate_count).toBe(0);

    expect(result.recommendation).toBeNull();
  });

  it("calculates risk-adjusted objectives correctly", () => {

    const example = {

      expected_profit: 100,

      profit_cvar_05: -50,
    };

    expect(calculateObjective(example, 0))
      .toBe(100);

    expect(calculateObjective(example, 1))
      .toBe(-50);

    expect(calculateObjective(example, 0.5))
      .toBe(25);
  });
});
