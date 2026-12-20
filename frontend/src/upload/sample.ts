import { toCsv } from "./csv";
import { mulberry32 } from "./pipeline";

const PRODUCTS = [
  { id: "SKU-1001", name: "Ceramic Coffee Mug", price: 8.5, base: 42, trend: 0.04 },
  { id: "SKU-1002", name: "Organic Cotton Tote", price: 12, base: 25, trend: 0.02 },
  { id: "SKU-1003", name: "Scented Soy Candle", price: 15.99, base: 31, trend: 0.06 },
  { id: "SKU-1004", name: "Linen Table Napkins (4)", price: 18, base: 14, trend: -0.01 },
  { id: "SKU-1005", name: "Glass Water Bottle", price: 11.25, base: 37, trend: 0.03 },
  { id: "SKU-1006", name: "Bamboo Cutting Board", price: 22.5, base: 11, trend: 0.0 },
];

/**
 * Deterministic daily sales for six products over 26 weeks, with a
 * weekly pattern, gentle trend, noise, promotions and a few returns.
 */
export function sampleSalesCsv(days = 182, end = "2026-11-30"): string {
  const random = mulberry32(2026);
  const endTime = Date.parse(`${end}T00:00:00Z`);
  const weekday = [0.8, 0.9, 0.95, 1.0, 1.15, 1.35, 1.1];
  const rows: (string | number)[][] = [
    ["date", "product_id", "product_name", "units_sold", "unit_price"],
  ];

  for (let d = days - 1; d >= 0; d--) {
    const time = endTime - d * 86_400_000;
    const date = new Date(time);
    const iso = date.toISOString().slice(0, 10);
    const week = (days - d) / 7;

    for (const product of PRODUCTS) {
      const promo = random() < 0.04;
      const price = promo ? +(product.price * 0.8).toFixed(2) : product.price;
      const expected =
        (product.base / 7)
        * weekday[date.getUTCDay()]
        * (1 + product.trend * week / 4)
        * (promo ? 1.6 : 1);
      const noise = 0.55 + random() * 0.9;
      const units = Math.max(0, Math.round(expected * noise));

      if (units > 0) rows.push([iso, product.id, product.name, units, price]);
      if (random() < 0.015) rows.push([iso, product.id, product.name, -1, price]);
    }
  }

  return toCsv(rows);
}

export function templateCsv(): string {
  return toCsv([
    ["date", "product_id", "product_name", "units_sold", "unit_price"],
    ["2026-09-01", "SKU-1001", "Ceramic Coffee Mug", 6, 8.5],
    ["2026-09-01", "SKU-1002", "Organic Cotton Tote", 3, 12],
    ["2026-09-02", "SKU-1001", "Ceramic Coffee Mug", 4, 8.5],
  ]);
}

export function downloadText(fileName: string, text: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
