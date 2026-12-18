import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatCurrency } from "../../utils/format";
import ChartPanel, {
  chartColors,
  chartHeights,
  chartTooltipStyle,
  chartTypography,
} from "./ChartPanel";
import type { ScenarioProfitPoint } from "./visualizationData";

export default function ScenarioProfitChart({
  data,
}: {
  data: ScenarioProfitPoint[];
}) {
  return (
    <ChartPanel
      title="Scenario profit comparison"
      description="Point-forecast operating profit vs weighted expected profit · GBP"
      ariaLabel="Grouped comparison of calculated weekly operating profit for product baseline assumptions and current assumptions"
      emptyMessage={data.length === 0 ? "No scenario results to compare." : undefined}
    >
      <ResponsiveContainer width="100%" height={chartHeights.comparison}>
        <BarChart data={data} margin={{ top: 8, right: 12, bottom: 8, left: 8 }}>
          <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="scenario" stroke={chartColors.muted} fontSize={chartTypography.axis} tickLine={false} axisLine={false} />
          <YAxis
            stroke={chartColors.muted}
            fontSize={chartTypography.axis}
            tickFormatter={value => formatCurrency(Number(value), 0)}
            tickLine={false}
            axisLine={false}
            width={72}
            label={{ value: "Operating profit (GBP)", angle: -90, position: "insideLeft", fill: chartColors.muted, fontSize: chartTypography.axis }}
          />
          <Tooltip
            formatter={(value, name) => [
              formatCurrency(Number(value)),
              String(name),
            ]}
            contentStyle={chartTooltipStyle}
          />
          <Bar dataKey="pointForecastProfit" name="Point-forecast profit" fill={chartColors.blue} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="expectedProfit" name="Weighted expected profit" fill={chartColors.violet} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
      <div className="chart-legend">
        <span><i className="legend-swatch blue" /> Point-forecast profit</span>
        <span><i className="legend-swatch violet" /> Weighted expected profit</span>
      </div>
    </ChartPanel>
  );
}
