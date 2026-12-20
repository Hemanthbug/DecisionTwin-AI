import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatCurrency, formatDate } from "../../utils/format";
import type { RetailProduct } from "../../types";
import ChartPanel, {
  chartColors,
  chartHeights,
  chartTooltipStyle,
  chartTypography,
} from "./ChartPanel";
import { buildTopProductComparison } from "./visualizationData";
import type { HistoryWindow } from "./visualizationData";

export default function TopProductsChart({
  products,
  selectedProductId,
  window,
  onSelect,
}: {
  onSelect: (id: string) => void;
  products: RetailProduct[];
  selectedProductId: string;
  window: HistoryWindow | null;
}) {
  const rows = useMemo(
    () => buildTopProductComparison(
      products,
      selectedProductId,
      5,
      window
    ),
    [products, selectedProductId, window]
  );
  const productNames = useMemo(
    () => new Map(rows.map(row => [row.productId, row.productName])),
    [rows]
  );
  const windowLabel = window
    ? `${formatDate(window.startDate)} – ${formatDate(window.endDate)}`
    : "no matching historical window";
  const selected = rows.find(row => row.selected);
  const selectedSummary = selected
    ? `${selected.productName}, ${formatCurrency(selected.revenue)} across ${selected.observations} observations`
    : "no selected product";
  const empty = rows.length === 0;

  return (
    <ChartPanel
      title="Top product sales"
      description={`Gross sales value for ${windowLabel} · Select a bar to filter`}
      ariaLabel={`Horizontal comparison of actual gross sales value for the top products in ${windowLabel}, including selected product ${selectedSummary}`}
      emptyMessage={empty ? "No product sales history to compare." : undefined}
    >
      <ResponsiveContainer width="100%" height={chartHeights.comparison}>
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 4, right: 12, bottom: 8, left: 4 }}
        >
          <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={value => formatCurrency(Number(value), 0)}
            stroke={chartColors.muted}
            fontSize={chartTypography.axis}
            tickLine={false}
            axisLine={false}
            label={{ value: "Gross sales value (USD)", position: "insideBottom", offset: -2, fill: chartColors.muted, fontSize: chartTypography.axis }}
          />
          <YAxis
            type="category"
            dataKey="productId"
            stroke={chartColors.muted}
            fontSize={chartTypography.compact}
            tickLine={false}
            axisLine={false}
            width={100}
            tickFormatter={value => {
              const label = productNames.get(String(value)) ?? String(value);
              return label.length > 15 ? `${label.slice(0, 12)}...` : label;
            }}
          />
          <Tooltip
            cursor={{ fill: "var(--chart-overlay)" }}
            labelFormatter={value =>
              `${productNames.get(String(value)) ?? String(value)} · ${value}`
            }
            formatter={(value, _name, item) => {
              const row = item.payload as (typeof rows)[number];
              return [
                `${formatCurrency(Number(value))} · ${row.observations} observations`,
                "Matched-window gross sales",
              ];
            }}
            contentStyle={chartTooltipStyle}
          />
          <Bar cursor="pointer" onClick={(_, index) => onSelect(rows[index].productId)} dataKey="revenue" name="Gross sales value" radius={[0, 5, 5, 0]} isAnimationActive={false}>
            {rows.map(row => (
              <Cell
                key={row.productId}
                fill={row.selected ? chartColors.amber : chartColors.blue}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="chart-legend">
        <span><i className="legend-swatch blue" /> Other products</span>
        <span><i className="legend-swatch amber" /> Selected product</span>
        {selected && (
          <span className="chart-legend-note">
            {selected.productName} · {formatCurrency(selected.revenue)}
          </span>
        )}
      </div>
    </ChartPanel>
  );
}
