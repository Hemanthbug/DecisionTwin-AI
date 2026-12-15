import type { DemoData } from "../types";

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

  if (data.schema_version !== "1.0.0") {
    throw new Error("Unsupported data schema.");
  }

  if (!Array.isArray(data.products)) {
    throw new Error("Invalid product catalog.");
  }

  if (data.products.length !== 20) {
    throw new Error("Unexpected product count.");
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

  for (const product of data.products) {

    if (product.history.length !== 90) {
      throw new Error(
        `Incomplete history for ${product.product_id}.`
      );
    }

    if (
      !Number.isFinite(product.forecast.baseline_weekly_sales)
      || product.forecast.baseline_weekly_sales < 0
    ) {
      throw new Error("Invalid forecast.");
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
      product.prediction_interval.lower
      > product.prediction_interval.upper
    ) {
      throw new Error("Invalid prediction interval.");
    }
  }

  return data;
}
