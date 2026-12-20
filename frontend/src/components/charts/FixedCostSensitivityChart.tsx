import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { SensitivityResult } from "../../engine/explainability";
import { formatCurrency, formatNumber } from "../../utils/format";
import ChartPanel, {
  chartColors,
  chartHeights,
  chartTooltipStyle,
  chartTypography,
} from "./ChartPanel";

export default function FixedCostSensitivityChart({
  results,
  minimumExpectedProfit,
}: {
  results: SensitivityResult[];
  minimumExpectedProfit: number;
}) {
  return (
    <ChartPanel
      title="Fixed-cost sensitivity"
      description="Maximum evaluated expected profit and feasible strategy count by tested fixed cost"
      ariaLabel={`Fixed-cost sensitivity chart across ${results.length} tested cost levels. Profit is shown in USD; feasible candidate count uses a separate axis.`}
      className="chart-panel-embedded"
      emptyMessage={results.length === 0 ? "Run counterfactual analysis to calculate fixed-cost sensitivity." : undefined}
    >
      <ResponsiveContainer width="100%" height={chartHeights.sensitivity}>
        <ComposedChart data={results} margin={{ top: 8, right: 18, bottom: 18, left: 8 }}>
          <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="fixed_cost"
            tickFormatter={value => formatCurrency(Number(value), 0)}
            stroke={chartColors.muted}
            fontSize={chartTypography.small}
            tickLine={false}
            axisLine={false}
            label={{ value: "Fixed weekly cost (USD)", position: "insideBottom", offset: -8, fill: chartColors.muted, fontSize: chartTypography.axis }}
          />
          <YAxis
            yAxisId="profit"
            stroke={chartColors.blue}
            fontSize={chartTypography.small}
            tickFormatter={value => formatCurrency(Number(value), 0)}
            tickLine={false}
            axisLine={false}
            width={74}
            label={{ value: "Expected profit (USD)", angle: -90, position: "insideLeft", fill: chartColors.blue, fontSize: chartTypography.axis }}
          />
          <YAxis
            yAxisId="count"
            orientation="right"
            stroke={chartColors.violet}
            fontSize={chartTypography.small}
            tickFormatter={value => formatNumber(Number(value))}
            tickLine={false}
            axisLine={false}
            width={42}
            label={{ value: "Feasible strategies", angle: 90, position: "insideRight", fill: chartColors.violet, fontSize: chartTypography.small }}
          />
          <Tooltip
            labelFormatter={value => `Fixed cost ${formatCurrency(Number(value))}`}
            formatter={(value, name) => [
              name === "Feasible strategies"
                ? formatNumber(Number(value))
                : value === null
                  ? "N/A"
                  : formatCurrency(Number(value)),
              String(name),
            ]}
            contentStyle={chartTooltipStyle}
          />
          <ReferenceLine
            yAxisId="profit"
            y={minimumExpectedProfit}
            stroke={chartColors.amber}
            strokeDasharray="5 4"
            label={{ value: "Minimum profit constraint", fill: chartColors.amber, fontSize: chartTypography.compact, position: "insideTopLeft" }}
          />
          <Bar
            yAxisId="profit"
            dataKey="maximum_expected_profit"
            name="Maximum expected profit"
            fill={chartColors.blue}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
          <Line
            yAxisId="count"
            type="monotone"
            dataKey="feasible_count"
            name="Feasible strategies"
            stroke={chartColors.violet}
            strokeWidth={2}
            dot={{ r: 4, fill: chartColors.violet }}
            activeDot={{ r: 5 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="chart-legend">
        <span><i className="legend-swatch blue" /> Maximum expected profit (USD)</span>
        <span><i className="legend-line violet" /> Feasible strategies (count)</span>
        <span><i className="legend-line amber" /> Minimum expected profit limit</span>
      </div>
    </ChartPanel>
  );
}
