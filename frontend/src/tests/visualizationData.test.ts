import {
  describe,
  expect,
  it,
} from "vitest";

import demoJSON from "../../public/data/decisiontwin-demo.json";

import type { DemoData } from "../types";

import { calculateOutcome } from "../engine/business";
import { simulateMonteCarlo } from "../engine/monteCarlo";
import {
  evaluateCandidate,
  optimize,
} from "../engine/optimizer";
import {
  buildHistoryWindow,
  aggregateSales,
  buildCalendarSales,
  buildForecastInterval,
  buildProfitAxisDomain,
  buildInventoryDemand,
  buildLossDistribution,
  buildOptimizerPlot,
  buildProfitHistogram,
  buildProfitWaterfall,
  buildScenarioProfitComparison,
  buildTopProductComparison,
  constraintPosition,
  filterHistoryToWindow,
  historyWindowDays,
} from "../components/charts/visualizationData";

const data = demoJSON as unknown as DemoData;
const product = data.products.find(
  item => item.product_id === data.default_product_id
)!;

describe("dashboard visualization data", () => {
  it("aggregates actual daily sales into calendar weeks without losing totals", () => {
    const daily = aggregateSales(product.history, "daily");
    const weekly = aggregateSales(product.history, "weekly");

    expect(daily).toHaveLength(product.history.length);
    expect(weekly.reduce((sum, item) => sum + item.days, 0))
      .toBe(product.history.length);
    expect(weekly[0].periodStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(weekly.reduce((sum, item) => sum + item.unitsSold, 0))
      .toBe(daily.reduce((sum, item) => sum + item.unitsSold, 0));
    expect(weekly.reduce((sum, item) => sum + item.revenue, 0))
      .toBeCloseTo(
        daily.reduce((sum, item) => sum + item.revenue, 0),
        8
      );
  });

  it("positions every actual calendar observation on the correct weekday", () => {
    const calendar = buildCalendarSales(product.history);

    expect(calendar).toHaveLength(product.history.length);
    expect(calendar.map(item => item.date))
      .toEqual(product.history.map(item => item.date));
    expect(calendar.every(item =>
      item.weekday >= 0 && item.weekday <= 6 && item.week >= 0
    )).toBe(true);
    expect(calendar.at(-1)?.date).toBe(product.forecast.as_of_date);
  });

  it("uses calendar positions when historical dates contain gaps", () => {
    const sparseHistory = [
      product.history[0],
      product.history[7],
    ];
    const calendar = buildCalendarSales(sparseHistory);

    expect(calendar[1].weekday).toBe(calendar[0].weekday);
    expect(calendar[1].week).toBe(calendar[0].week + 1);
  });

  it("applies a shared date window without inventing missing observations", () => {
    const window = buildHistoryWindow(product.history, 30);
    const filtered = filterHistoryToWindow(product.history, window);

    expect(window).not.toBeNull();
    expect(historyWindowDays(window)).toBe(30);
    expect(filtered.every(day =>
      day.date >= window!.startDate && day.date <= window!.endDate
    )).toBe(true);
    expect(filtered.length).toBeLessThanOrEqual(30);
    expect(filterHistoryToWindow(product.history, null)).toEqual([]);
    expect(buildHistoryWindow([], null)).toBeNull();
  });

  it("keeps the selected product in the actual top-sales comparison", () => {
    const comparison = buildTopProductComparison(
      data.products,
      product.product_id,
      5
    );

    expect(comparison.length).toBeLessThanOrEqual(5);
    expect(comparison.some(item => item.selected)).toBe(true);
    expect(comparison).toEqual(
      [...comparison].sort((a, b) => b.revenue - a.revenue)
    );
    expect(comparison.every(item => item.revenue >= 0)).toBe(true);

    const window = buildHistoryWindow(product.history, 30);
    const filteredComparison = buildTopProductComparison(
      data.products,
      product.product_id,
      5,
      window
    );
    const selected = filteredComparison.find(item => item.selected);
    const selectedHistory = filterHistoryToWindow(product.history, window);

    expect(selected?.revenue).toBe(
      selectedHistory.reduce((total, day) => total + day.gross_sales_value, 0)
    );
    expect(buildTopProductComparison(
      data.products,
      product.product_id,
      5,
      null
    )).toEqual([]);
  });

  it("represents the seven-day forecast as one aggregate interval", () => {
    const [point] = buildForecastInterval(
      product.forecast.forecast_start,
      product.forecast.forecast_end,
      product.forecast.baseline_weekly_sales,
      product.prediction_interval
    );

    expect(point.period).toContain(product.forecast.forecast_start);
    expect(point.forecast).toBe(product.forecast.baseline_weekly_sales);
    expect(point.lower).toBe(product.prediction_interval.lower);
    expect(point.upper).toBe(product.prediction_interval.upper);
    expect(point.intervalWidth).toBeCloseTo(point.upper - point.lower);
    expect(buildForecastInterval(
      product.forecast.forecast_start,
      product.forecast.forecast_end,
      product.forecast.baseline_weekly_sales,
      product.prediction_interval
    )).toHaveLength(1);
  });

  it("preserves bootstrap frequency across profit bins and loss segments", () => {
    const simulation = simulateMonteCarlo(
      product.default_scenario,
      product.uncertainty.bootstrap
    );
    const histogram = buildProfitHistogram(simulation.rows);
    const distribution = buildLossDistribution(simulation.rows);

    expect(histogram.reduce((sum, bin) => sum + bin.count, 0))
      .toBe(simulation.summary.simulations);
    expect(histogram.reduce((sum, bin) => sum + bin.lossCount, 0))
      .toBe(
        simulation.rows
          .filter(row => row.loss)
          .reduce((sum, row) => sum + row.count, 0)
      );
    expect(distribution.reduce((sum, item) => sum + item.count, 0))
      .toBe(simulation.summary.simulations);
    expect(distribution.reduce((sum, item) => sum + item.sharePct, 0))
      .toBeCloseTo(100);
  });

  it("handles all-zero and negative profit distributions without losing weights", () => {
    const bins = buildProfitHistogram([
      { operating_profit: -10, loss: true, count: 2 },
      { operating_profit: 0, loss: false, count: 3 },
    ]);
    const zeroBin = buildProfitHistogram([
      { operating_profit: 0, loss: false, count: 5 },
    ]);
    const lossOnlyBins = buildProfitHistogram([
      { operating_profit: -10, loss: true, count: 1 },
      { operating_profit: -5, loss: true, count: 1 },
    ]);

    expect(bins.reduce((total, bin) => total + bin.count, 0)).toBe(5);
    expect(bins.reduce((total, bin) => total + bin.lossCount, 0)).toBe(2);
    expect(zeroBin).toHaveLength(1);
    expect(zeroBin[0].center).toBe(0);
    expect(zeroBin[0].count).toBe(5);
    const lossDomain = buildProfitAxisDomain(lossOnlyBins);
    expect(lossDomain[0]).toBeLessThan(0);
    expect(lossDomain[1]).toBeGreaterThan(0);
    expect(buildProfitHistogram([])).toEqual([]);
    expect(buildLossDistribution([])).toEqual([]);
  });

  it("rejects invalid chart counts and non-finite constraints", () => {
    expect(() => buildProfitHistogram([
      { operating_profit: 0, loss: false, count: 0 },
    ])).toThrow(/positive integers/);
    expect(() => constraintPosition(Number.NaN, 10))
      .toThrow(/must be finite/);
  });

  it("reconciles profit waterfall and expected inventory to engine outputs", () => {
    const outcome = calculateOutcome(product.default_scenario);
    const waterfall = buildProfitWaterfall(outcome);
    const simulation = simulateMonteCarlo(
      product.default_scenario,
      product.uncertainty.bootstrap
    );
    const [inventory] = buildInventoryDemand(simulation.summary);

    expect(waterfall.at(-1)?.range)
      .toEqual([
        Math.min(0, outcome.operating_profit),
        Math.max(0, outcome.operating_profit),
      ]);
    expect(
      waterfall[0].amount
      - waterfall[1].amount
      - waterfall[2].amount
      - waterfall[3].amount
    ).toBeCloseTo(outcome.operating_profit, 8);
    expect(inventory.sold + inventory.remaining)
      .toBeCloseTo(
        product.default_scenario.opening_inventory
        + product.default_scenario.reorder_quantity,
        8
      );
    expect(inventory.unmetDemand)
      .toBe(simulation.summary.expected_missed_sales);

    const lossScenario = {
      ...product.default_scenario,
      fixed_cost: product.default_scenario.fixed_cost + 100_000,
    };
    const lossOutcome = calculateOutcome(lossScenario);
    const lossWaterfall = buildProfitWaterfall(lossOutcome);

    expect(lossOutcome.operating_profit).toBeLessThan(0);
    expect(lossWaterfall.at(-1)?.range)
      .toEqual([lossOutcome.operating_profit, 0]);
    expect(
      lossWaterfall[0].amount
      - lossWaterfall[1].amount
      - lossWaterfall[2].amount
      - lossWaterfall[3].amount
    ).toBeCloseTo(lossOutcome.operating_profit, 8);
  });

  it("compares point-forecast and weighted expected scenario profit", () => {
    const baselineOutcome = calculateOutcome(product.default_scenario);
    const currentScenario = {
      ...product.default_scenario,
      fixed_cost: product.default_scenario.fixed_cost / 2,
    };
    const currentOutcome = calculateOutcome(currentScenario);
    const baselineSimulation = simulateMonteCarlo(
      product.default_scenario,
      product.uncertainty.bootstrap
    );
    const currentSimulation = simulateMonteCarlo(
      currentScenario,
      product.uncertainty.bootstrap
    );
    const comparison = buildScenarioProfitComparison(
      baselineOutcome.operating_profit,
      currentOutcome.operating_profit,
      baselineSimulation.summary.expected_profit,
      currentSimulation.summary.expected_profit
    );

    expect(comparison).toHaveLength(2);
    expect(comparison[0].scenario).toBe("Product baseline");
    expect(comparison[1].scenario).toBe("Current assumptions");
    expect(comparison[0].expectedProfit)
      .toBe(baselineSimulation.summary.expected_profit);
    expect(comparison[1].pointForecastProfit)
      .toBe(currentOutcome.operating_profit);
  });

  it("keeps evaluated candidates, feasibility, baseline and diagnostic distinct", () => {
    const result = optimize(
      product.default_scenario,
      product.uncertainty.bootstrap,
      data.benchmark.constraints,
      data.benchmark.reference_order_quantities
    );
    const baseline = evaluateCandidate(
      product.default_scenario,
      product.uncertainty.bootstrap,
      data.benchmark.constraints
    );
    const plot = buildOptimizerPlot(result, baseline);

    expect(plot.feasible.length + plot.infeasible.length)
      .toBe(result.candidate_count);
    expect(plot.baseline[0].key).toContain("baseline-");
    expect(plot.diagnostic[0].key).toContain("diagnostic-");
    expect(plot.recommendation).toHaveLength(
      result.recommendation ? 1 : 0
    );
    expect(plot.infeasible.every(item => !item.feasible)).toBe(true);
    expect(plot.feasible.every(item => item.feasible)).toBe(true);
  });

  it("places actual constraint values and limits on one comparable track", () => {
    const position = constraintPosition(120, 100);

    expect(position.actualPct).toBeGreaterThan(position.limitPct);
    expect(position.actualPct).toBeLessThan(100);
    expect(position.limitPct).toBeGreaterThan(0);
  });
});
