import type { DemoData } from "../types";

function isIsoDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(date.getTime())
    && date.toISOString().slice(0, 10) === value;
}

export async function loadDemoData(
  signal?: AbortSignal
): Promise<DemoData> {

  const response = await fetch(
    `${import.meta.env.BASE_URL}data/decisiontwin-demo.json`,
    { signal }
  );

  if (!response.ok) {
    throw new Error(
      `Unable to load product data (${response.status}).`
    );
  }

  const data = await response.json() as DemoData;

  validateDemoData(data);

  return data;
}

export function validateDemoData(data: DemoData): void {

  if (data.schema_version !== "1.0.0") {
    throw new Error("Unsupported data schema.");
  }

  if (
    !Number.isSafeInteger(data.forecast_horizon_days)
    || data.forecast_horizon_days <= 0
  ) {
    throw new Error("Invalid forecast horizon.");
  }

  if (!Array.isArray(data.products) || data.products.length === 0) {
    throw new Error("Invalid product catalog.");
  }

  const ids = new Set(
    data.products.map(product => product.product_id)
  );

  if (ids.size !== data.products.length) {
    throw new Error("Duplicate product identifiers.");
  }

  if (!ids.has(data.default_product_id)) {
    throw new Error("Default product is missing.");
  }

  if (
    !Number.isSafeInteger(data.simulation_count)
    || data.simulation_count <= 0
  ) {
    throw new Error("Invalid simulation count.");
  }

  for (const product of data.products) {

    if (!Array.isArray(product.history)) {
      throw new Error(
        `Invalid history for ${product.product_id}.`
      );
    }

    const observedDates = new Set<string>();
    for (const observation of product.history) {
      if (
        !isIsoDate(observation.date)
        || !Number.isFinite(observation.units_sold)
        || !Number.isFinite(observation.cancelled_units)
        || !Number.isFinite(observation.gross_sales_value)
        || (
          observation.selling_price !== null
          && !Number.isFinite(observation.selling_price)
        )
      ) {
        throw new Error(
          `Invalid historical observation for ${product.product_id}.`
        );
      }
      if (observedDates.has(observation.date)) {
        throw new Error(
          `Duplicate historical date for ${product.product_id}.`
        );
      }
      observedDates.add(observation.date);
    }

    if (
      !Number.isFinite(product.forecast.baseline_weekly_sales)
      || product.forecast.baseline_weekly_sales < 0
      || !isIsoDate(product.forecast.as_of_date)
      || !isIsoDate(product.forecast.forecast_start)
      || !isIsoDate(product.forecast.forecast_end)
    ) {
      throw new Error("Invalid forecast.");
    }

    const forecastDays = Math.floor(
      (
        new Date(`${product.forecast.forecast_end}T00:00:00Z`).getTime()
        - new Date(`${product.forecast.forecast_start}T00:00:00Z`).getTime()
      ) / 86_400_000
    ) + 1;
    if (forecastDays !== data.forecast_horizon_days) {
      throw new Error("Forecast dates do not match the configured horizon.");
    }

    const samples = product.uncertainty.bootstrap;

    if (
      !Array.isArray(samples)
      || samples.some(item =>
        !Number.isFinite(item.residual)
        || !Number.isSafeInteger(item.count)
        || item.count <= 0
      )
    ) {
      throw new Error("Invalid bootstrap entries.");
    }

    const sampleCount = samples.reduce(
      (total, entry) => total + entry.count,
      0
    );

    if (sampleCount !== data.simulation_count) {
      throw new Error("Invalid bootstrap sample count.");
    }

    if (
      !Number.isFinite(product.prediction_interval.lower)
      || !Number.isFinite(product.prediction_interval.upper)
      || !Number.isFinite(product.prediction_interval.nominal_coverage_pct)
      || product.prediction_interval.nominal_coverage_pct <= 0
      || product.prediction_interval.nominal_coverage_pct > 100
      || product.prediction_interval.lower
      > product.prediction_interval.upper
    ) {
      throw new Error("Invalid prediction interval.");
    }
  }

}
