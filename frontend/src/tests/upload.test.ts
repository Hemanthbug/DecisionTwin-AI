import { describe, expect, test } from "vitest";

import { parseCsv } from "../upload/csv";
import {
  detectColumns,
  detectDateFormat,
  mappingProblems,
  parseDate,
  parseNumber,
} from "../upload/columns";
import {
  bootstrapResiduals,
  forecastMetrics,
  isServiceLine,
  quantile,
  runPipeline,
  SIMULATION_COUNT,
  type PipelineOptions,
} from "../upload/pipeline";
import { sampleSalesCsv } from "../upload/sample";
import { validateDemoData } from "../services/demoData";

const defaults = {
  datasetName: "Test",
  dateFormat: "auto" as const,
  asOfDate: null,
  maxProducts: 20,
  costRatio: 0.6,
  fixedCost: 100,
  holdingCost: 0.05,
  elasticity: -1,
  excludeServiceLines: true,
};

describe("CSV parsing", () => {
  test("handles quotes, embedded commas, newlines and BOM", () => {
    const table = parseCsv('﻿a,b,c\r\n1,"x, y",3\n2,"line\nbreak","say ""hi"""\n');
    expect(table.headers).toEqual(["a", "b", "c"]);
    expect(table.rows).toEqual([
      ["1", "x, y", "3"],
      ["2", "line\nbreak", 'say "hi"'],
    ]);
  });

  test("detects semicolon and tab delimiters", () => {
    expect(parseCsv("a;b\n1;2").rows).toEqual([["1", "2"]]);
    expect(parseCsv("a\tb\n1\t2").delimiter).toBe("\t");
  });
});

describe("column detection", () => {
  test("maps UCI Online Retail headers", () => {
    const mapping = detectColumns([
      "Invoice", "StockCode", "Description", "Quantity",
      "InvoiceDate", "Price", "Customer ID", "Country",
    ]);
    expect(mapping).toMatchObject({
      invoice: 0, product: 1, name: 2, quantity: 3, date: 4, price: 5,
    });
    expect(mappingProblems(mapping)).toEqual([]);
  });

  test("maps simple daily sales headers and reports missing price", () => {
    const mapping = detectColumns(["Date", "SKU", "Units Sold"]);
    expect(mapping).toMatchObject({ date: 0, product: 1, quantity: 2 });
    expect(mappingProblems(mapping)).toContain(
      "Choose a unit price or revenue column."
    );
  });
});

describe("value parsing", () => {
  test("parses date formats", () => {
    expect(parseDate("2011-12-01 08:26:00", "ymd")).toBe("2011-12-01");
    expect(parseDate("12/1/2010 8:26", "mdy")).toBe("2010-12-01");
    expect(parseDate("13/02/2024", "dmy")).toBe("2024-02-13");
    expect(parseDate("2/30/2024", "mdy")).toBeNull();
    expect(detectDateFormat(["01/02/2024", "25/02/2024"])).toBe("dmy");
    expect(detectDateFormat(["12/1/2010 8:26"])).toBe("mdy");
  });

  test("parses currency and locale numbers", () => {
    expect(parseNumber("$1,234.50")).toBe(1234.5);
    expect(parseNumber("1.234,50")).toBe(1234.5);
    expect(parseNumber("2,5")).toBe(2.5);
    expect(parseNumber("(12)")).toBe(-12);
    expect(parseNumber("abc")).toBeNull();
  });

  test("recognises service lines", () => {
    expect(isServiceLine("POST", "POSTAGE")).toBe(true);
    expect(isServiceLine("85123A", "Discount")).toBe(true);
    expect(isServiceLine("85123A", "CREAM HANGING HEART")).toBe(false);
  });
});

describe("statistics", () => {
  test("quantile matches numpy linear interpolation", () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([10, 0, 5], 0.05)).toBeCloseTo(0.5);
  });

  test("bootstrap is seeded and sums to the simulation count", () => {
    const first = bootstrapResiduals([-5, 0, 5, 10]);
    expect(first).toEqual(bootstrapResiduals([-5, 0, 5, 10]));
    expect(first.reduce((sum, row) => sum + row.count, 0)).toBe(SIMULATION_COUNT);
  });

  test("forecast metrics follow the Python definitions", () => {
    const metrics = forecastMetrics([
      { prediction: 10, actual: 8, lower: 5, upper: 12 },
      { prediction: 10, actual: 14, lower: 5, upper: 12 },
    ]);
    expect(metrics.mae).toBe(3);
    expect(metrics.bias).toBe(-1);
    expect(metrics.wape).toBeCloseTo((6 / 22) * 100, 5);
    expect(metrics.interval_coverage_pct).toBe(50);
  });
});

describe("pipeline", () => {
  const table = parseCsv(sampleSalesCsv());
  const options: PipelineOptions = { ...defaults, mapping: detectColumns(table.headers) };
  const { data, report } = runPipeline(table, options);

  test("produces a dataset the dashboard accepts", () => {
    expect(() => validateDemoData(data)).not.toThrow();
    expect(data.demo_mode).toBe("uploaded");
    expect(data.products).toHaveLength(6);
    expect(data.default_product_id).toBe(data.benchmark.product_id);
  });

  test("forecast equals the selected model applied to the history", () => {
    for (const product of data.products) {
      const units = product.history.map(day => day.units_sold);
      const sum = (n: number) => units.slice(-n).reduce((a, b) => a + b, 0);
      const expected = {
        moving_average_28: (sum(28) / 28) * 7,
        moving_average_14: (sum(14) / 14) * 7,
        previous_week: sum(7),
      }[report.selected_model as "moving_average_28"];

      if (expected !== undefined) {
        expect(product.forecast.baseline_weekly_sales).toBeCloseTo(expected, 3);
      }
      expect(product.prediction_interval.lower).toBeLessThanOrEqual(
        product.prediction_interval.upper
      );
    }
  });

  test("reports cleaning, backtests and optimisation", () => {
    expect(report.rows_read).toBe(table.rows.length);
    expect(report.leaderboard[0].model).toBe(report.selected_model);
    expect(report.leaderboard.map(row => row.mae)).toEqual(
      [...report.leaderboard.map(row => row.mae)].sort((a, b) => a - b)
    );
    for (const product of report.products) {
      expect(product.optimizer.candidate_count).toBeGreaterThan(0);
    }
    // Negative quantities are cancellations, not sales.
    const cancelled = data.products.flatMap(p => p.history).reduce(
      (sum, day) => sum + day.cancelled_units, 0
    );
    expect(cancelled).toBeGreaterThan(0);
  });

  test("rejects files without enough history", () => {
    const short = parseCsv("date,sku,qty,price\n2026-01-01,A,3,2\n2026-01-02,A,4,2\n");
    expect(() =>
      runPipeline(short, { ...defaults, mapping: detectColumns(short.headers) })
    ).toThrow(/enough history/);
  });
});
