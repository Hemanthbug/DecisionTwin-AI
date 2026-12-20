/*
 * Uploaded-dataset analysis pipeline.
 *
 * Turns raw sales rows into the same DemoData structure the dashboard
 * uses for the bundled UCI dataset, following the project's Python
 * methodology:
 *
 *  1. Clean and aggregate rows to a daily product panel
 *     (gross units, cancelled units, gross sales, weighted price).
 *  2. Backtest candidate forecasting models at weekly,
 *     non-overlapping origins and select the lowest-MAE model.
 *  3. Calibrate empirical forecast residuals, hold out the most
 *     recent origins as a test set, and report accuracy metrics.
 *  4. Bootstrap 10,000 residual draws with a fixed seed.
 *  5. Build the default business scenario and constraints, then run
 *     the Monte Carlo simulation and constrained optimizer.
 */

import type {
  BootstrapEntry,
  BusinessScenario,
  CandidateResult,
  DemoData,
  ForecastMetrics,
  HistoricalObservation,
  OptimizationConstraints,
  RetailProduct,
  ValidationResult,
} from "../types";

import {
  evaluateCandidate,
  optimize,
  type EvaluatedCandidate,
} from "../engine/optimizer";

import type { ParsedTable } from "./csv";
import {
  addDays,
  daysBetween,
  detectDateFormat,
  parseDate,
  parseNumber,
  type ColumnMapping,
  type DateFormat,
} from "./columns";

export const HORIZON_DAYS = 7;
export const WINDOW_DAYS = 28;
export const SIMULATION_COUNT = 10_000;
export const RANDOM_SEED = 42;
export const MIN_ORIGINS = 6;
export const MAX_TEST_ORIGINS = 4;
export const HISTORY_EXPORT_DAYS = 180;
export const MIN_HISTORY_DAYS =
  WINDOW_DAYS + HORIZON_DAYS * MIN_ORIGINS;

export interface PipelineOptions {
  datasetName: string;
  mapping: ColumnMapping;
  dateFormat: DateFormat;
  asOfDate?: string | null;
  maxProducts: number;
  costRatio: number;
  fixedCost: number;
  holdingCost: number;
  elasticity: number;
  /** Skip postage, fees, discounts and manual adjustments. */
  excludeServiceLines: boolean;
}

/* Codes from the project's Python cleaning step (clean_retail_data.py). */
const SERVICE_CODES = new Set([
  "POST", "DOT", "M", "C2", "D", "S", "BANK CHARGES", "ADJUST",
  "AMAZONFEE", "B", "CRUK", "TEST001",
]);

const SERVICE_NAME =
  /\b(postage|carriage|bank charges?|amazon fee|discount|adjust(ment)?|manual|shipping|delivery charge)\b/i;

export function isServiceLine(productId: string, name: string) {
  return SERVICE_CODES.has(productId.toUpperCase()) || SERVICE_NAME.test(name);
}

export interface ProductSummary {
  product_id: string;
  product_name: string;
  history_days: number;
  gross_sales_value: number;
  forecast: number;
  lower: number;
  upper: number;
  reference_price: number;
  test_wape: number | null;
  test_mae: number;
  current_plan: {
    selling_price: number;
    reorder_quantity: number;
    expected_profit: number;
    probability_of_loss_pct: number;
    expected_fill_rate_pct: number | null;
  };
  optimizer: {
    status: "feasible" | "no_feasible_strategy";
    candidate_count: number;
    feasible_count: number;
    selling_price: number | null;
    reorder_quantity: number | null;
    expected_profit: number | null;
    probability_of_loss_pct: number | null;
    note: string;
  };
}

export interface PipelineReport {
  dataset_name: string;
  rows_read: number;
  rows_used: number;
  rows_skipped: number;
  skip_reasons: Record<string, number>;
  date_format: Exclude<DateFormat, "auto">;
  date_start: string;
  date_end: string;
  as_of_date: string;
  products_found: number;
  products_eligible: number;
  products_analyzed: number;
  ineligible_reasons: Record<string, number>;
  selected_model: string;
  leaderboard: ValidationResult[];
  products: ProductSummary[];
  warnings: string[];
  duration_ms: number;
}

export interface PipelineResult {
  data: DemoData;
  report: PipelineReport;
}

export type ProgressCallback = (stage: string, percent: number) => void;

/* ---------------- Numeric helpers ---------------- */

function round(value: number, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** numpy-style linear quantile. */
export function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) throw new Error("Empty quantile input.");
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function bootstrapResiduals(
  residuals: number[],
  count = SIMULATION_COUNT,
  seed = RANDOM_SEED
): BootstrapEntry[] {
  if (!residuals.length) throw new Error("No residuals to bootstrap.");

  const random = mulberry32(seed);
  const tally = new Map<number, number>();

  for (let i = 0; i < count; i++) {
    const value = residuals[Math.floor(random() * residuals.length)];
    tally.set(value, (tally.get(value) ?? 0) + 1);
  }

  return [...tally.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([residual, n]) => ({ residual, count: n }));
}

interface Forecast {
  prediction: number;
  actual: number;
  lower?: number;
  upper?: number;
}

export function forecastMetrics(rows: Forecast[]): ForecastMetrics {
  const n = rows.length;
  const errors = rows.map(row => row.actual - row.prediction);
  const absolute = errors.reduce((sum, e) => sum + Math.abs(e), 0);
  const squared = errors.reduce((sum, e) => sum + e * e, 0);
  const actualTotal = rows.reduce((sum, row) => sum + row.actual, 0);
  const actualMean = actualTotal / n;
  const totalVariance = rows.reduce(
    (sum, row) => sum + (row.actual - actualMean) ** 2,
    0
  );

  const withInterval = rows.filter(
    row => row.lower !== undefined && row.upper !== undefined
  );
  const covered = withInterval.filter(
    row => row.actual >= row.lower! && row.actual <= row.upper!
  ).length;

  return {
    mae: round(absolute / n, 6),
    rmse: round(Math.sqrt(squared / n), 6),
    wape: actualTotal > 0 ? round((absolute / actualTotal) * 100, 6) : null,
    bias: round(-errors.reduce((sum, e) => sum + e, 0) / n, 6),
    r2: n > 1 && totalVariance > 0 ? round(1 - squared / totalVariance, 6) : null,
    records: n,
    interval_coverage_pct: withInterval.length
      ? round((covered / withInterval.length) * 100, 6)
      : 0,
    mean_interval_width: withInterval.length
      ? round(
          withInterval.reduce((sum, row) => sum + (row.upper! - row.lower!), 0)
            / withInterval.length,
          6
        )
      : 0,
  };
}

/* ---------------- Forecasting models ---------------- */

type Model = {
  name: string;
  predict: (units: number[], index: number) => number;
};

function mean(units: number[], from: number, to: number) {
  let total = 0;
  for (let i = from; i <= to; i++) total += units[i];
  return total / (to - from + 1);
}

export const models: Model[] = [
  {
    name: "moving_average_28",
    predict: (u, i) => mean(u, i - 27, i) * HORIZON_DAYS,
  },
  {
    name: "moving_average_14",
    predict: (u, i) => mean(u, i - 13, i) * HORIZON_DAYS,
  },
  {
    name: "previous_week",
    predict: (u, i) => mean(u, i - 6, i) * HORIZON_DAYS,
  },
  {
    name: "historical_mean",
    predict: (u, i) => mean(u, 0, i) * HORIZON_DAYS,
  },
];

/* ---------------- Aggregation ---------------- */

interface DayTotals {
  units: number;
  cancelled: number;
  gross: number;
}

interface ProductAccumulator {
  id: string;
  name: string;
  days: Map<string, DayTotals>;
}

interface ProductPanel {
  id: string;
  name: string;
  start: string;
  dates: string[];
  units: number[];
  history: HistoricalObservation[];
  recentGross: number;
  referencePrice: number | null;
}

function bump(reasons: Record<string, number>, key: string) {
  reasons[key] = (reasons[key] ?? 0) + 1;
}

function aggregate(
  table: ParsedTable,
  options: PipelineOptions,
  dateFormat: Exclude<DateFormat, "auto">,
  skip: Record<string, number>
) {
  const { mapping } = options;
  const products = new Map<string, ProductAccumulator>();
  let used = 0;
  let minDate = "9999-12-31";
  let maxDate = "0000-01-01";

  const col = (row: string[], index: number | null) =>
    index === null ? undefined : row[index];

  for (const row of table.rows) {
    const date = parseDate(col(row, mapping.date) ?? "", dateFormat);
    if (!date) {
      bump(skip, "Unreadable date");
      continue;
    }

    const productId = (col(row, mapping.product) ?? "").trim();
    if (!productId) {
      bump(skip, "Missing product ID");
      continue;
    }

    const quantity = parseNumber(col(row, mapping.quantity));
    if (quantity === null) {
      bump(skip, "Unreadable quantity");
      continue;
    }
    if (quantity === 0) {
      bump(skip, "Zero quantity");
      continue;
    }

    const rowName = (col(row, mapping.name) ?? "").trim();
    if (options.excludeServiceLines && isServiceLine(productId, rowName)) {
      bump(skip, "Postage, fees and adjustments");
      continue;
    }

    const invoice = (col(row, mapping.invoice) ?? "").trim();
    const cancelled = quantity < 0 || /^c/i.test(invoice);

    let value = 0;
    if (!cancelled) {
      const price = parseNumber(col(row, mapping.price));
      const revenue = parseNumber(col(row, mapping.revenue));

      if (price !== null && price > 0) {
        value = price * quantity;
      } else if (revenue !== null && revenue > 0) {
        value = revenue;
      } else {
        bump(skip, "Missing or non-positive price");
        continue;
      }
    }

    let product = products.get(productId);
    if (!product) {
      product = { id: productId, name: "", days: new Map() };
      products.set(productId, product);
    }

    if (rowName) product.name = rowName;

    let day = product.days.get(date);
    if (!day) {
      day = { units: 0, cancelled: 0, gross: 0 };
      product.days.set(date, day);
    }

    if (cancelled) {
      day.cancelled += Math.abs(quantity);
    } else {
      day.units += quantity;
      day.gross += value;
    }

    used += 1;
    if (date < minDate) minDate = date;
    if (date > maxDate) maxDate = date;
  }

  return { products, used, minDate, maxDate };
}

function buildPanel(product: ProductAccumulator, asOf: string): ProductPanel | null {
  const activeDates = [...product.days.keys()].filter(date => date <= asOf).sort();
  if (!activeDates.length) return null;

  const start = activeDates[0];
  const length = daysBetween(start, asOf) + 1;
  const dates: string[] = [];
  const units: number[] = [];
  const history: HistoricalObservation[] = [];
  let referencePrice: number | null = null;
  let recentGross = 0;
  const recentStart = addDays(asOf, -89);

  for (let i = 0; i < length; i++) {
    const date = addDays(start, i);
    const day = product.days.get(date);
    const sold = day ? Math.max(0, day.units) : 0;
    const gross = day ? day.gross : 0;
    const price = sold > 0 && gross > 0 ? gross / sold : null;

    if (price !== null) referencePrice = price;
    if (date >= recentStart) recentGross += gross;

    dates.push(date);
    units.push(sold);
    history.push({
      date,
      units_sold: round(sold, 4),
      cancelled_units: round(day ? day.cancelled : 0, 4),
      gross_sales_value: round(gross, 4),
      selling_price: price === null ? null : round(price, 4),
    });
  }

  return {
    id: product.id,
    name: product.name || product.id,
    start,
    dates,
    units,
    history,
    recentGross,
    referencePrice,
  };
}

/** Weekly origins, oldest first: each forecasts the following 7 days. */
function originIndexes(panel: ProductPanel): number[] {
  const last = panel.units.length - 1;
  const indexes: number[] = [];
  for (let i = last - HORIZON_DAYS; i - (WINDOW_DAYS - 1) >= 0; i -= HORIZON_DAYS) {
    indexes.push(i);
  }
  return indexes.reverse();
}

function actualAfter(units: number[], index: number) {
  let total = 0;
  for (let i = index + 1; i <= index + HORIZON_DAYS; i++) total += units[i];
  return total;
}

/* ---------------- Business defaults ---------------- */

function defaultScenario(
  forecast: number,
  referencePrice: number,
  options: PipelineOptions
): BusinessScenario {
  return {
    baseline_weekly_sales: round(forecast, 4),
    reference_price: referencePrice,
    selling_price: referencePrice,
    unit_cost: Math.max(0.01, round(referencePrice * options.costRatio, 2)),
    opening_inventory: Math.ceil(forecast * 0.7),
    reorder_quantity: Math.ceil(forecast * 0.3),
    fixed_cost: options.fixedCost,
    holding_cost_per_unit: options.holdingCost,
    price_elasticity: options.elasticity,
  };
}

function defaultConstraints(scenario: BusinessScenario): OptimizationConstraints {
  const pence = Math.max(1, Math.round(scenario.reference_price * 100));
  const minimum = Math.max(1, Math.floor((pence * 83) / 100));
  const maximum = Math.floor((pence * 117 + 99) / 100);
  const priceStep = Math.max(1, Math.ceil((maximum - minimum) / 40));

  const forecast = scenario.baseline_weekly_sales;
  const budget = Math.max(
    100,
    Math.ceil((scenario.unit_cost * forecast) / 10) * 10
  );
  const capacity = Math.max(
    1500,
    Math.ceil((scenario.opening_inventory + forecast * 2) / 100) * 100
  );
  const maxOrder = Math.min(
    capacity - scenario.opening_inventory,
    Math.floor(budget / scenario.unit_cost)
  );

  return {
    min_price_pence: minimum,
    max_price_pence: Math.max(minimum, maximum),
    price_step_pence: priceStep,
    reorder_step: Math.max(1, Math.ceil(maxOrder / 24)),
    procurement_budget: budget,
    inventory_capacity: capacity,
    max_loss_probability_pct: 40,
    min_fill_rate_pct: 80,
    min_expected_profit: 0,
    risk_aversion: 0.3,
  };
}

function toCandidate(candidate: EvaluatedCandidate): CandidateResult {
  return {
    selling_price: candidate.selling_price,
    reorder_quantity: candidate.reorder_quantity,
    available_inventory: candidate.available_inventory,
    procurement_cost: candidate.procurement_cost,
    expected_profit: candidate.expected_profit,
    profit_cvar_05: candidate.profit_cvar_05,
    probability_of_loss_pct: candidate.probability_of_loss_pct,
    stockout_probability_pct: candidate.stockout_probability_pct,
    expected_fill_rate_pct: candidate.expected_fill_rate_pct,
    expected_cash_flow: candidate.expected_cash_flow,
    objective_score: candidate.objective_score,
    feasible: candidate.feasible,
    constraint_violations: candidate.constraint_violations,
  };
}

function hashSeed(text: string) {
  let hash = RANDOM_SEED;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 2_654_435_761);
  }
  return hash >>> 0;
}

/* ---------------- Pipeline ---------------- */

export function runPipeline(
  table: ParsedTable,
  options: PipelineOptions,
  onProgress: ProgressCallback = () => {}
): PipelineResult {
  const started = Date.now();
  const skip: Record<string, number> = {};
  const ineligible: Record<string, number> = {};
  const warnings: string[] = [];

  /* 1. Clean and aggregate */
  onProgress("Cleaning and aggregating rows", 10);

  const dateColumn = options.mapping.date;
  const dateFormat =
    options.dateFormat === "auto"
      ? detectDateFormat(
          table.rows
            .slice(0, 5000)
            .map(row => (dateColumn === null ? "" : row[dateColumn] ?? ""))
        )
      : options.dateFormat;

  const aggregated = aggregate(table, options, dateFormat, skip);

  if (aggregated.used === 0) {
    throw new Error(
      "No usable rows were found. Check the column mapping and date format."
    );
  }

  const asOf =
    options.asOfDate && options.asOfDate <= aggregated.maxDate
      ? options.asOfDate
      : aggregated.maxDate;

  /* 2. Build daily panels and check eligibility */
  onProgress("Building daily sales panels", 30);

  const eligible: ProductPanel[] = [];

  for (const product of aggregated.products.values()) {
    const panel = buildPanel(product, asOf);
    if (!panel) {
      bump(ineligible, "No sales on or before the analysis date");
      continue;
    }
    if (panel.units.length < MIN_HISTORY_DAYS) {
      bump(ineligible, `Less than ${MIN_HISTORY_DAYS} days of history`);
      continue;
    }
    if (panel.referencePrice === null) {
      bump(ineligible, "No selling price recorded");
      continue;
    }
    const recent = panel.units.slice(-WINDOW_DAYS).reduce((a, b) => a + b, 0);
    if (recent <= 0) {
      bump(ineligible, "No sales in the last 28 days");
      continue;
    }
    eligible.push(panel);
  }

  if (!eligible.length) {
    const reasons = Object.entries(ineligible)
      .map(([reason, count]) => `${reason} (${count})`)
      .join(", ");
    throw new Error(
      `No product has enough history to analyse. Each product needs at least ${MIN_HISTORY_DAYS} days of sales up to the analysis date${
        reasons ? `. Found: ${reasons}` : ""
      }.`
    );
  }

  eligible.sort((a, b) => b.recentGross - a.recentGross);
  const selected = eligible.slice(0, Math.max(1, options.maxProducts));

  /* 3. Backtest models and select the best */
  onProgress("Backtesting forecasting models", 45);

  interface Split {
    panel: ProductPanel;
    calibration: number[];
    test: number[];
  }

  const splits: Split[] = selected.map(panel => {
    const origins = originIndexes(panel);
    const testCount = Math.min(MAX_TEST_ORIGINS, Math.floor(origins.length / 3));
    return {
      panel,
      calibration: origins.slice(0, origins.length - testCount),
      test: origins.slice(origins.length - testCount),
    };
  });

  const leaderboard: ValidationResult[] = models.map(model => {
    const rows: Forecast[] = [];
    for (const split of splits) {
      for (const index of split.calibration) {
        rows.push({
          prediction: Math.max(0, model.predict(split.panel.units, index)),
          actual: actualAfter(split.panel.units, index),
        });
      }
    }
    const metrics = forecastMetrics(rows);
    return {
      model: model.name,
      evaluation: "non_overlapping_weekly",
      mae: metrics.mae,
      rmse: metrics.rmse,
      wape: metrics.wape,
      bias: metrics.bias,
      r2: metrics.r2,
      records: metrics.records,
    };
  });

  leaderboard.sort((a, b) => a.mae - b.mae);
  const bestModel = models.find(model => model.name === leaderboard[0].model)!;

  /* 4. Calibrate, test, bootstrap and optimise each product */
  const products: RetailProduct[] = [];
  const summaries: ProductSummary[] = [];
  const allTest: Forecast[] = [];
  let calibrationTotal = 0;
  let benchmark: DemoData["benchmark"] | null = null;

  splits.forEach((split, position) => {
    onProgress(
      `Simulating and optimising ${split.panel.id}`,
      55 + Math.round((position / splits.length) * 40)
    );

    const { panel } = split;
    const units = panel.units;
    const predict = (index: number) => Math.max(0, bestModel.predict(units, index));

    const calibrationResiduals = split.calibration.map(
      index => actualAfter(units, index) - predict(index)
    );
    const q05 = quantile(calibrationResiduals, 0.05);
    const q95 = quantile(calibrationResiduals, 0.95);

    const testRows: Forecast[] = split.test.map(index => {
      const prediction = predict(index);
      return {
        prediction,
        actual: actualAfter(units, index),
        lower: Math.max(0, prediction + q05),
        upper: Math.max(0, prediction + q95),
      };
    });
    allTest.push(...testRows);
    calibrationTotal += calibrationResiduals.length;

    const residuals = [
      ...calibrationResiduals,
      ...split.test.map(index => actualAfter(units, index) - predict(index)),
    ].map(value => round(value, 4));

    const lastIndex = units.length - 1;
    const forecast = predict(lastIndex);
    const referencePrice = Math.max(0.01, round(panel.referencePrice!, 2));

    const scenario = defaultScenario(forecast, referencePrice, options);
    const constraints = defaultConstraints(scenario);
    const bootstrap = bootstrapResiduals(residuals, SIMULATION_COUNT, hashSeed(panel.id));

    const testMetrics = testRows.length
      ? forecastMetrics(testRows)
      : forecastMetrics(
          split.calibration.slice(-1).map(index => ({
            prediction: predict(index),
            actual: actualAfter(units, index),
          }))
        );

    const extraOrders = [
      scenario.reorder_quantity,
      Math.floor(scenario.reorder_quantity * 0.75),
      Math.ceil(scenario.reorder_quantity * 1.25),
    ];

    const baseline = evaluateCandidate(scenario, bootstrap, constraints);
    const optimization = optimize(scenario, bootstrap, constraints, extraOrders);
    const recommendation = optimization.recommendation;
    const diagnostic = optimization.best_diagnostic_candidate ?? baseline;

    if (position === 0) {
      benchmark = {
        product_id: panel.id,
        constraints,
        baseline: toCandidate(baseline),
        expected_status: optimization.status,
        expected_candidate_count: optimization.candidate_count,
        expected_feasible_count: optimization.feasible_candidate_count,
        best_diagnostic_candidate: toCandidate(diagnostic),
        reference_order_quantities: extraOrders,
      };
    }

    const lower = Math.max(0, forecast + quantile(residuals, 0.05));
    const upper = Math.max(0, forecast + quantile(residuals, 0.95));

    products.push({
      product_id: panel.id,
      product_name: panel.name,
      forecast: {
        product_id: panel.id,
        as_of_date: asOf,
        forecast_start: addDays(asOf, 1),
        forecast_end: addDays(asOf, HORIZON_DAYS),
        baseline_weekly_sales: round(forecast, 4),
        reference_price: referencePrice,
      },
      prediction_interval: {
        nominal_coverage_pct: 90,
        lower: round(lower, 4),
        upper: round(Math.max(lower, upper), 4),
      },
      uncertainty: {
        calibration_records: residuals.length,
        calibration_end: asOf,
        residuals,
        bootstrap,
      },
      history: panel.history.slice(-HISTORY_EXPORT_DAYS),
      default_scenario: scenario,
      default_constraints: constraints,
      historical_test_metrics: testMetrics,
    });

    const violations = diagnostic.constraint_violations;

    summaries.push({
      product_id: panel.id,
      product_name: panel.name,
      history_days: units.length,
      gross_sales_value: round(panel.recentGross, 2),
      forecast: round(forecast, 2),
      lower: round(lower, 2),
      upper: round(Math.max(lower, upper), 2),
      reference_price: referencePrice,
      test_wape: testMetrics.wape,
      test_mae: testMetrics.mae,
      current_plan: {
        selling_price: scenario.selling_price,
        reorder_quantity: scenario.reorder_quantity,
        expected_profit: round(baseline.expected_profit, 2),
        probability_of_loss_pct: round(baseline.probability_of_loss_pct, 2),
        expected_fill_rate_pct: baseline.expected_fill_rate_pct,
      },
      optimizer: {
        status: optimization.status,
        candidate_count: optimization.candidate_count,
        feasible_count: optimization.feasible_candidate_count,
        selling_price: recommendation?.selling_price ?? null,
        reorder_quantity: recommendation?.reorder_quantity ?? null,
        expected_profit: recommendation ? round(recommendation.expected_profit, 2) : null,
        probability_of_loss_pct: recommendation
          ? round(recommendation.probability_of_loss_pct, 2)
          : null,
        note: recommendation
          ? "Best feasible plan under the default constraints."
          : `No plan meets every constraint${violations ? `: ${violations}` : ""}.`,
      },
    });

    if (residuals.length < 20) {
      warnings.push(
        `${panel.id}: only ${residuals.length} weekly forecast errors are available, so risk estimates are less reliable.`
      );
    }
  });

  onProgress("Packaging results", 97);

  const heldOut = allTest.length ? forecastMetrics(allTest) : products[0].historical_test_metrics;
  const totalRows = table.rows.length;
  const skipped = totalRows - aggregated.used;

  if (skipped > totalRows * 0.2) {
    warnings.unshift(
      `${skipped.toLocaleString("en-GB")} of ${totalRows.toLocaleString("en-GB")} rows were skipped. Check the column mapping if this is unexpected.`
    );
  }
  if (eligible.length > selected.length) {
    warnings.push(
      `${eligible.length} products were eligible; the top ${selected.length} by recent sales value were analysed.`
    );
  }

  const data: DemoData = {
    schema_version: "1.0.0",
    application: "DecisionTwin AI",
    currency: "GBP",
    demo_mode: "uploaded",
    as_of_date: asOf,
    default_product_id: products[0].product_id,
    forecast_horizon_days: HORIZON_DAYS,
    simulation_count: SIMULATION_COUNT,
    random_seed: RANDOM_SEED,
    data_source: {
      name: options.datasetName,
      author: "Uploaded dataset",
      doi: "",
      license: "Private upload, processed in your browser",
      url: "",
      transformations:
        "Cleaned, aggregated to daily product sales and backtested in the browser.",
    },
    model_evaluation: {
      selected_model: bestModel.name,
      validation_results: leaderboard,
      held_out_test: {
        selected_model: bestModel.name,
        calibration_records: calibrationTotal,
        calibrated_products: products.length,
        test_evaluated: allTest.length > 0,
        nominal_interval_coverage_pct: 90,
        all_test_origins: heldOut,
        non_overlapping_weekly: heldOut,
      },
    },
    products,
    benchmark: benchmark!,
    limitations: [
      "Results are based only on the uploaded file and its recorded sales.",
      "Recorded sales are a proxy for demand; stockouts in the data hide true demand.",
      `Unit cost defaults to ${Math.round(options.costRatio * 100)}% of the last selling price; adjust it in Digital Twin.`,
      "Prediction intervals are empirical estimates from weekly backtests, not guarantees.",
      "Simulation probabilities are conditional on historical forecast errors and assumptions.",
    ],
  };

  const report: PipelineReport = {
    dataset_name: options.datasetName,
    rows_read: totalRows,
    rows_used: aggregated.used,
    rows_skipped: skipped,
    skip_reasons: skip,
    date_format: dateFormat,
    date_start: aggregated.minDate,
    date_end: aggregated.maxDate,
    as_of_date: asOf,
    products_found: aggregated.products.size,
    products_eligible: eligible.length,
    products_analyzed: products.length,
    ineligible_reasons: ineligible,
    selected_model: bestModel.name,
    leaderboard,
    products: summaries,
    warnings,
    duration_ms: Date.now() - started,
  };

  onProgress("Done", 100);
  return { data, report };
}
