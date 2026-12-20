import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { BusinessOutcome } from "../../engine/business";
import { formatCurrency } from "../../utils/format";
import ChartPanel, {
  chartColors,
  chartHeights,
  chartTooltipStyle,
  chartTypography,
} from "./ChartPanel";
import { buildProfitWaterfall } from "./visualizationData";

const colors = {
  revenue: chartColors.green,
  cost: chartColors.red,
  profit: chartColors.cyan,
};

export default function ProfitWaterfallChart({
  outcome,
}: {
  outcome: BusinessOutcome;
}) {
  const rows = useMemo(
    () => buildProfitWaterfall(outcome),
    [outcome]
  );

  return (
    <ChartPanel
      title="Operating profit bridge"
      description="Revenue less cost of goods sold, holding and fixed costs · USD"
      ariaLabel={`Profit waterfall: revenue ${formatCurrency(outcome.revenue)}, COGS ${formatCurrency(outcome.cost_of_goods_sold)}, holding ${formatCurrency(outcome.holding_cost)}, fixed costs ${formatCurrency(outcome.fixed_cost)}, operating profit ${formatCurrency(outcome.operating_profit)}`}
    >
      <ResponsiveContainer width="100%" height={chartHeights.waterfall}>
        <BarChart data={rows} margin={{ top: 8, right: 14, bottom: 10, left: 8 }}>
          <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" interval={0} stroke={chartColors.muted} fontSize={chartTypography.compact} tickLine={false} axisLine={false} />
          <YAxis
            type="number"
            domain={["auto", "auto"]}
            stroke={chartColors.muted}
            fontSize={chartTypography.axis}
            tickFormatter={value => formatCurrency(Number(value), 0)}
            tickLine={false}
            axisLine={false}
            width={72}
            label={{ value: "Cumulative value (USD)", angle: -90, position: "insideLeft", fill: chartColors.muted, fontSize: chartTypography.axis }}
          />
          <ReferenceLine y={0} stroke={chartColors.muted} strokeDasharray="3 3" />
          <Tooltip
            labelFormatter={value => String(value)}
            formatter={value => {
              if (!Array.isArray(value)) {
                return [formatCurrency(Number(value)), "Cumulative value"];
              }
              return [
                `${formatCurrency(Number(value[0]))} to ${formatCurrency(Number(value[1]))}`,
                "Step range",
              ];
            }}
            contentStyle={chartTooltipStyle}
          />
          <Bar dataKey="range" name="Profit bridge" isAnimationActive={false}>
            {rows.map(row => (
              <Cell key={row.label} fill={colors[row.kind]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="chart-legend">
        <span><i className="legend-swatch green" /> Revenue</span>
        <span><i className="legend-swatch red" /> Costs deducted</span>
        <span><i className="legend-swatch cyan" /> Operating profit</span>
      </div>
    </ChartPanel>
  );
}
