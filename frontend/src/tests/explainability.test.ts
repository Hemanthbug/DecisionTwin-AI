import {
  describe,
  expect,
  it,
} from "vitest";

import demoJSON
  from "../../public/data/decisiontwin-demo.json";

import type { DemoData } from "../types";

import {
  explainConstraints,
  fixedCostSensitivity,
} from "../engine/explainability";

const data = demoJSON as unknown as DemoData;

const benchmark = data.benchmark;

const product = data.products.find(
  item => item.product_id === benchmark.product_id
)!;

const candidate = benchmark.best_diagnostic_candidate;

const constraints = benchmark.constraints;


describe("Explainable decision engine", () => {

  it("identifies the three violated business constraints", () => {

    const checks = explainConstraints(
      candidate,
      constraints
    );

    const violations = checks
      .filter(check => !check.satisfied)
      .map(check => check.name);

    expect(violations).toEqual([
      "Probability of loss",
      "Expected fill rate",
      "Expected operating profit",
    ]);
  });

  it("calculates numerical constraint gaps", () => {

    const checks = explainConstraints(
      candidate,
      constraints
    );

    expect(
      checks.find(
        item => item.name === "Probability of loss"
      )?.gap
    ).toBeCloseTo(7.55, 6);

    expect(
      checks.find(
        item => item.name === "Expected fill rate"
      )?.gap
    ).toBeCloseTo(8.8573648776, 6);
  });

  it("rejects undefined fill rate", () => {

    const checks = explainConstraints(
      {
        ...candidate,
        expected_fill_rate_pct: null,
      },
      constraints
    );

    const fillRate = checks.find(
      item => item.name === "Expected fill rate"
    );

    expect(fillRate?.satisfied).toBe(false);
    expect(fillRate?.gap).toBeNull();
  });

  it("reproduces fixed-cost sensitivity evidence", () => {

    const result = fixedCostSensitivity(
      product.default_scenario,
      product.uncertainty.bootstrap,
      constraints,
      benchmark.reference_order_quantities
    );

    expect(result.length).toBe(5);

    expect(
      result.map(item => item.feasible_count)
    ).toEqual([0, 0, 0, 0, 0]);

    expect(result[0].maximum_expected_profit)
      .toBeCloseTo(-3.655048, 6);

    expect(result[4].maximum_expected_profit)
      .toBeCloseTo(96.344952, 6);

    expect(result[4].maximum_fill_rate_pct)
      .toBeCloseTo(78.790518878, 6);
  });

  it("handles a feasible cost-reduction experiment", () => {

    const result = fixedCostSensitivity(

      {
        baseline_weekly_sales: 100,
        reference_price: 10,
        selling_price: 10,
        unit_cost: 4,
        opening_inventory: 100,
        reorder_quantity: 0,
        fixed_cost: 700,
        holding_cost_per_unit: 0,
        price_elasticity: -1,
      },

      [{ residual: 0, count: 10000 }],

      {
        ...constraints,
        min_price_pence: 1000,
        max_price_pence: 1000,
        procurement_budget: 0,
        inventory_capacity: 100,
        min_fill_rate_pct: 100,
        max_loss_probability_pct: 0,
      }
    );

    expect(result[0].feasible_count).toBe(0);

    expect(
      result.some(item => item.feasible_count > 0)
    ).toBe(true);
  });

});
