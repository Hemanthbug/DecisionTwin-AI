import type {
  CandidateResult,
  HistoricalObservation,
  OptimizationConstraints,
  PredictionInterval,
  RetailProduct,
} from "../../types";

import type { BusinessOutcome } from "../../engine/business";
import type {
  SimulationSummary,
  WeightedOutcome,
} from "../../engine/monteCarlo";
import type {
  EvaluatedCandidate,
  OptimizationResult,
} from "../../engine/optimizer";

export interface SalesAggregate {
  periodStart: string;
  unitsSold: number;
  revenue: number;
  days: number;
}

export interface CalendarSalesDay {
  date: string;
  unitsSold: number;
  revenue: number;
  weekday: number;
  week: number;
}

export interface HistoryWindow {
  startDate: string;
  endDate: string;
}

export interface ProductSalesTotal {
  productId: string;
  productName: string;
  revenue: number;
  observations: number;
  selected: boolean;
}

export interface ForecastIntervalPoint {
  period: string;
  horizonDays: number;
  lower: number;
  forecast: number;
  upper: number;
  intervalWidth: number;
}

export interface ProfitBin {
  lower: number;
  upper: number;
  center: number;
  count: number;
  lossCount: number;
  nonLossCount: number;
  sharePct: number;
}

export interface LossDistributionPoint {
  name: "Loss" | "Non-loss";
  count: number;
  sharePct: number;
}

export interface ProfitWaterfallPoint {
  label: string;
  range: [number, number];
  amount: number;
  kind: "revenue" | "cost" | "profit";
}

export interface ScenarioProfitPoint {
  scenario: string;
  pointForecastProfit: number;
  expectedProfit: number;
}

export interface InventoryDemandPoint {
  period: string;
  sold: number;
  remaining: number;
  unmetDemand: number;
}

export interface CandidatePlotPoint {
  key: string;
  sellingPrice: number;
  reorderQuantity: number;
  x: number;
  y: number;
  feasible: boolean;
}

export interface OptimizerPlotData {
  feasible: CandidatePlotPoint[];
  infeasible: CandidatePlotPoint[];
  baseline: CandidatePlotPoint[];
  diagnostic: CandidatePlotPoint[];
  recommendation: CandidatePlotPoint[];
}

function toUtcDate(value: string): Date {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid historical date: ${value}`);
  }
  return date;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function buildHistoryWindow(
  history: HistoricalObservation[],
  rangeDays: number | null
): HistoryWindow | null {
  if (
    rangeDays !== null
    && (!Number.isSafeInteger(rangeDays) || rangeDays < 1)
  ) {
    throw new Error("Historical range must be a positive number of days.");
  }
  if (history.length === 0) return null;

  const timestamps = history.reduce(
    (range, day) => {
      const timestamp = toUtcDate(day.date).getTime();
      return {
        earliest: Math.min(range.earliest, timestamp),
        latest: Math.max(range.latest, timestamp),
      };
    },
    { earliest: Infinity, latest: -Infinity }
  );
  const earliest = new Date(timestamps.earliest);
  const latest = new Date(timestamps.latest);
  const start = rangeDays === null
    ? earliest
    : new Date(latest.getTime());

  if (rangeDays !== null) {
    start.setUTCDate(start.getUTCDate() - rangeDays + 1);
  }

  return {
    startDate: isoDate(start),
    endDate: isoDate(latest),
  };
}

export function filterHistoryToWindow(
  history: HistoricalObservation[],
  window: HistoryWindow | null
): HistoricalObservation[] {
  if (window === null) return [];
  const start = toUtcDate(window.startDate);
  const end = toUtcDate(window.endDate);
  if (start > end) {
    throw new Error("Historical range start must not follow its end.");
  }

  return history
    .filter(day => day.date >= window.startDate && day.date <= window.endDate)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function historyWindowDays(window: HistoryWindow | null): number {
  if (window === null) return 0;
  const start = toUtcDate(window.startDate);
  const end = toUtcDate(window.endDate);
  return Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

export function aggregateSales(
  history: HistoricalObservation[],
  period: "daily" | "weekly"
): SalesAggregate[] {
  const sorted = [...history].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  if (period === "daily") {
    return sorted.map(day => ({
      periodStart: day.date,
      unitsSold: day.units_sold,
      revenue: day.gross_sales_value,
      days: 1,
    }));
  }

  const weeks = new Map<string, SalesAggregate>();

  for (const day of sorted) {
    const date = toUtcDate(day.date);
    const daysSinceMonday = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - daysSinceMonday);
    const periodStart = isoDate(date);
    const aggregate = weeks.get(periodStart) ?? {
      periodStart,
      unitsSold: 0,
      revenue: 0,
      days: 0,
    };

    aggregate.unitsSold += day.units_sold;
    aggregate.revenue += day.gross_sales_value;
    aggregate.days += 1;
    weeks.set(periodStart, aggregate);
  }

  return [...weeks.values()].sort((a, b) =>
    a.periodStart.localeCompare(b.periodStart)
  );
}

export function buildCalendarSales(
  history: HistoricalObservation[]
): CalendarSalesDay[] {
  const sorted = [...history].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  if (sorted.length === 0) return [];

  const firstDayOffset = (
    toUtcDate(sorted[0].date).getUTCDay() + 6
  ) % 7;
  const firstWeek = toUtcDate(sorted[0].date);
  firstWeek.setUTCDate(firstWeek.getUTCDate() - firstDayOffset);

  return sorted.map(day => {
    const date = toUtcDate(day.date);
    return {
      date: day.date,
      unitsSold: day.units_sold,
      revenue: day.gross_sales_value,
      weekday: (date.getUTCDay() + 6) % 7,
      week: Math.floor(
        (date.getTime() - firstWeek.getTime()) / 604_800_000
      ),
    };
  });
}

export function buildTopProductComparison(
  products: RetailProduct[],
  selectedProductId: string,
  limit = 5,
  window?: HistoryWindow | null
): ProductSalesTotal[] {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new Error("Product comparison limit must be positive.");
  }
  if (window === null) return [];

  const totals = products.flatMap(product => {
    const history = window === undefined
      ? product.history
      : filterHistoryToWindow(product.history, window);
    if (history.length === 0) return [];

    return [{
      productId: product.product_id,
      productName: product.product_name,
      revenue: history.reduce(
        (sum, day) => sum + day.gross_sales_value,
        0
      ),
      observations: history.length,
      selected: product.product_id === selectedProductId,
    }];
  }).sort((a, b) =>
    b.revenue - a.revenue || a.productId.localeCompare(b.productId)
  );

  const selected = totals.find(item => item.selected);
  const topProducts = totals.slice(0, limit);

  if (
    selected
    && !topProducts.some(item => item.productId === selected.productId)
  ) {
    topProducts.splice(-1, 1, selected);
    topProducts.sort((a, b) =>
      b.revenue - a.revenue || a.productId.localeCompare(b.productId)
    );
  }

  return topProducts;
}

export function buildForecastInterval(
  start: string,
  end: string,
  forecast: number,
  interval: PredictionInterval
): ForecastIntervalPoint[] {
  if (
    !Number.isFinite(forecast)
    || !Number.isFinite(interval.lower)
    || !Number.isFinite(interval.upper)
    || !Number.isFinite(interval.nominal_coverage_pct)
    || interval.nominal_coverage_pct <= 0
    || interval.nominal_coverage_pct > 100
    || interval.lower > interval.upper
  ) {
    throw new Error("Invalid forecast interval values.");
  }
  const startDate = toUtcDate(start);
  const endDate = toUtcDate(end);
  if (start > end) {
    throw new Error("Forecast start must not follow its end.");
  }
  const horizonDays = Math.floor(
    (endDate.getTime() - startDate.getTime()) / 86_400_000
  ) + 1;
  if (!Number.isSafeInteger(horizonDays) || horizonDays < 1) {
    throw new Error("Forecast interval must span a positive number of days.");
  }

  return [{
    period: `${start} – ${end}`,
    horizonDays,
    lower: interval.lower,
    forecast,
    upper: interval.upper,
    intervalWidth: interval.upper - interval.lower,
  }];
}

export function buildProfitHistogram(
  rows: Pick<WeightedOutcome, "operating_profit" | "loss" | "count">[],
  binCount = 12
): ProfitBin[] {
  if (!Number.isSafeInteger(binCount) || binCount < 1) {
    throw new Error("Histogram bin count must be positive.");
  }

  if (rows.length === 0) return [];
  validateWeightedCounts(rows);
  if (rows.some(row => !Number.isFinite(row.operating_profit))) {
    throw new Error("Histogram profits must be finite.");
  }

  const { minimum, maximum } = rows.reduce(
    (bounds, row) => ({
      minimum: Math.min(bounds.minimum, row.operating_profit),
      maximum: Math.max(bounds.maximum, row.operating_profit),
    }),
    { minimum: Infinity, maximum: -Infinity }
  );
  const profitRange = maximum - minimum;
  if (!Number.isFinite(profitRange)) {
    throw new Error("Histogram profit range exceeds the supported range.");
  }
  const width = profitRange === 0 ? 0 : profitRange / binCount;
  const totalCount = rows.reduce((sum, row) => sum + row.count, 0);

  const bins: ProfitBin[] = Array.from(
    { length: width === 0 ? 1 : binCount },
    (_, index) => {
      const lower = width === 0 ? minimum : minimum + index * width;
      const upper = width === 0 ? maximum : minimum + (index + 1) * width;
      return {
        lower,
        upper,
        center: (lower + upper) / 2,
        count: 0,
        lossCount: 0,
        nonLossCount: 0,
        sharePct: 0,
      };
    }
  );

  for (const row of rows) {
    const index = width === 0
      ? 0
      : Math.min(
        bins.length - 1,
        Math.max(0, Math.floor((row.operating_profit - minimum) / width))
      );
    const bin = bins[index];
    bin.count += row.count;
    if (row.loss) {
      bin.lossCount += row.count;
    } else {
      bin.nonLossCount += row.count;
    }
  }

  for (const bin of bins) {
    bin.sharePct = totalCount > 0 ? bin.count / totalCount * 100 : 0;
  }

  return bins;
}

export function buildLossDistribution(
  rows: Pick<WeightedOutcome, "loss" | "count">[]
): LossDistributionPoint[] {
  validateWeightedCounts(rows);
  const totalCount = rows.reduce((sum, row) => sum + row.count, 0);
  if (totalCount === 0) return [];

  const lossCount = rows.reduce(
    (sum, row) => sum + (row.loss ? row.count : 0),
    0
  );
  const nonLossCount = totalCount - lossCount;

  return [
    { name: "Loss", count: lossCount, sharePct: lossCount / totalCount * 100 },
    {
      name: "Non-loss",
      count: nonLossCount,
      sharePct: nonLossCount / totalCount * 100,
    },
  ];
}

export function buildProfitAxisDomain(
  bins: ProfitBin[]
): [number, number] {
  const minimum = bins[0]?.lower ?? 0;
  const maximum = bins.at(-1)?.upper ?? 0;
  const padding = Math.max(
    (maximum - minimum) * 0.04,
    Math.abs(minimum) * 0.02,
    Math.abs(maximum) * 0.02,
    1
  );
  const domain: [number, number] = [
    Math.min(minimum, 0) - padding,
    Math.max(maximum, 0) + padding,
  ];
  if (!domain.every(Number.isFinite)) {
    throw new Error("Profit chart domain exceeds the supported range.");
  }
  return domain;
}

function validateWeightedCounts(
  rows: Pick<WeightedOutcome, "count">[]
): void {
  let total = 0;
  for (const row of rows) {
    if (!Number.isSafeInteger(row.count) || row.count <= 0) {
      throw new Error("Weighted chart counts must be positive integers.");
    }
    total += row.count;
  }
  if (!Number.isSafeInteger(total)) {
    throw new Error("Weighted chart total exceeds the safe integer range.");
  }
}

function rangeBetween(start: number, end: number): [number, number] {
  return [Math.min(start, end), Math.max(start, end)];
}

export function buildProfitWaterfall(
  outcome: BusinessOutcome
): ProfitWaterfallPoint[] {
  const afterCogs = outcome.revenue - outcome.cost_of_goods_sold;
  const afterHolding = afterCogs - outcome.holding_cost;
  const afterFixed = afterHolding - outcome.fixed_cost;

  return [
    {
      label: "Revenue",
      range: rangeBetween(0, outcome.revenue),
      amount: outcome.revenue,
      kind: "revenue",
    },
    {
      label: "COGS",
      range: rangeBetween(outcome.revenue, afterCogs),
      amount: outcome.cost_of_goods_sold,
      kind: "cost",
    },
    {
      label: "Holding",
      range: rangeBetween(afterCogs, afterHolding),
      amount: outcome.holding_cost,
      kind: "cost",
    },
    {
      label: "Fixed cost",
      range: rangeBetween(afterHolding, afterFixed),
      amount: outcome.fixed_cost,
      kind: "cost",
    },
    {
      label: "Net profit",
      range: rangeBetween(0, outcome.operating_profit),
      amount: outcome.operating_profit,
      kind: "profit",
    },
  ];
}

export function buildScenarioProfitComparison(
  baselinePointForecastProfit: number,
  currentPointForecastProfit: number,
  baselineExpectedProfit: number,
  currentExpectedProfit: number
): ScenarioProfitPoint[] {
  return [
    {
      scenario: "Product baseline",
      pointForecastProfit: baselinePointForecastProfit,
      expectedProfit: baselineExpectedProfit,
    },
    {
      scenario: "Current assumptions",
      pointForecastProfit: currentPointForecastProfit,
      expectedProfit: currentExpectedProfit,
    },
  ];
}

export function buildInventoryDemand(
  summary: SimulationSummary
): InventoryDemandPoint[] {
  return [{
    period: "Expected weekly units",
    sold: summary.expected_units_sold,
    remaining: summary.expected_remaining_inventory,
    unmetDemand: summary.expected_missed_sales,
  }];
}

function plotPoint(
  candidate: CandidateResult,
  role: string
): CandidatePlotPoint {
  return {
    key: `${role}-${candidate.selling_price}-${candidate.reorder_quantity}`,
    sellingPrice: candidate.selling_price,
    reorderQuantity: candidate.reorder_quantity,
    x: candidate.probability_of_loss_pct,
    y: candidate.expected_profit,
    feasible: candidate.feasible,
  };
}

export function buildOptimizerPlot(
  result: OptimizationResult,
  baseline: EvaluatedCandidate
): OptimizerPlotData {
  return {
    feasible: result.candidates
      .filter(candidate => candidate.feasible)
      .map(candidate => plotPoint(candidate, "evaluated")),
    infeasible: result.candidates
      .filter(candidate => !candidate.feasible)
      .map(candidate => plotPoint(candidate, "evaluated")),
    baseline: [plotPoint(baseline, "baseline")],
    diagnostic: result.best_diagnostic_candidate
      ? [plotPoint(result.best_diagnostic_candidate, "diagnostic")]
      : [],
    recommendation: result.recommendation
      ? [plotPoint(result.recommendation, "recommendation")]
      : [],
  };
}

export function constraintPosition(
  actual: number,
  limit: number
): { actualPct: number; limitPct: number; zeroPct: number } {
  if (!Number.isFinite(actual) || !Number.isFinite(limit)) {
    throw new Error("Constraint positions must be finite.");
  }
  const minimum = Math.min(0, actual, limit);
  const maximum = Math.max(0, actual, limit);
  const span = maximum - minimum || Math.max(Math.abs(maximum), 1);
  const padding = span * 0.08;
  const domainMinimum = minimum - padding;
  const domainMaximum = maximum + padding;
  const domainSpan = domainMaximum - domainMinimum;

  return {
    zeroPct: -domainMinimum / domainSpan * 100,
    actualPct: (actual - domainMinimum) / domainSpan * 100,
    limitPct: (limit - domainMinimum) / domainSpan * 100,
  };
}

export function empiricalCDF(rows: Pick<WeightedOutcome,"operating_profit"|"count">[]) {
  validateWeightedCounts(rows);
  const mass = new Map<number,number>();
  let total = 0;
  for (const {operating_profit:profit,count} of rows) {
    if (!Number.isFinite(profit)) throw new Error("Invalid profit.");
    mass.set(profit,(mass.get(profit) ?? 0)+count);
    total += count;
  }
  let cumulative = 0;
  return [...mass].sort(([a],[b])=>a-b).map(([profit,count])=>{
    cumulative += count;
    return {profit,count,percentage:cumulative/total*100};
  });
}

export function stockShares(summary: SimulationSummary) {
  const sold = summary.expected_units_sold;
  const remaining = summary.expected_remaining_inventory;
  const unmet = summary.expected_missed_sales;
  return [
    {name:"Inventory utilization",first:"Sold",second:"Remaining",sold,other:remaining,
      share:sold+remaining>0 ? sold/(sold+remaining)*100 : null},
    {name:"Demand fulfillment",first:"Fulfilled",second:"Unmet",sold,other:unmet,
      share:sold+unmet>0 ? sold/(sold+unmet)*100 : null},
  ];
}
