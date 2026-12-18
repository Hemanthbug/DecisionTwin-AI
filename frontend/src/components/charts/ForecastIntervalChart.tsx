import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ForecastContext, PredictionInterval } from "../../types";
import { formatNumber } from "../../utils/format";
import ChartPanel, {
  chartColors,
  chartHeights,
  chartTooltipStyle,
  chartTypography,
} from "./ChartPanel";
import { buildForecastInterval } from "./visualizationData";

export default function ForecastIntervalChart({
  forecast,
  interval,
}: {
  forecast: ForecastContext;
  interval: PredictionInterval;
}) {
  const [point] = useMemo(
    () => buildForecastInterval(
      forecast.forecast_start,
      forecast.forecast_end,
      forecast.baseline_weekly_sales,
      interval
    ),
    [forecast, interval]
  );

  return (
    <ChartPanel
      title={`${point.horizonDays}-day aggregate forecast`}
      description={`Empirical ${interval.nominal_coverage_pct}% prediction interval · recorded sales proxy`}
      ariaLabel={`One ${point.horizonDays}-day aggregate forecast of ${formatNumber(point.forecast, 2)} units, with empirical interval from ${formatNumber(point.lower, 2)} to ${formatNumber(point.upper, 2)} units. No daily forecasts are shown.`}
    >
      <div className="forecast-callouts">
        <span>Lower <strong>{formatNumber(point.lower, 2)} units</strong></span>
        <span className="forecast-callout-point">Forecast <strong>{formatNumber(point.forecast, 2)} units</strong></span>
        <span>Upper <strong>{formatNumber(point.upper, 2)} units</strong></span>
      </div>
      <ResponsiveContainer width="100%" height={chartHeights.forecast}>
        <BarChart
          data={[point]}
          layout="vertical"
          margin={{ top: 10, right: 20, bottom: 16, left: 8 }}
        >
          <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, "dataMax"]}
            tickFormatter={value => formatNumber(Number(value))}
            stroke={chartColors.muted}
            fontSize={chartTypography.axis}
            tickLine={false}
            axisLine={false}
            label={{ value: `Units across the full ${point.horizonDays}-day period`, position: "insideBottom", offset: -4, fill: chartColors.muted, fontSize: chartTypography.axis }}
          />
          <YAxis
            type="category"
            dataKey="period"
            width={170}
            stroke={chartColors.muted}
            fontSize={chartTypography.axis}
            tickLine={false}
            axisLine={false}
            tickFormatter={() => `${point.horizonDays}-day total`}
          />
          <Tooltip
            labelFormatter={() => point.period}
            formatter={(value, name) => {
              const label = String(name);
              const amount = Number(value);
              return [
                `${formatNumber(amount, 2)} units`,
                label === "Interval width" ? "Interval width" : label,
              ];
            }}
            contentStyle={chartTooltipStyle}
          />
          <Bar dataKey="lower" name="Lower estimate" stackId="interval" fill="transparent" legendType="none" isAnimationActive={false} />
          <Bar dataKey="intervalWidth" name="Interval width" stackId="interval" fill={chartColors.cyan} radius={[4, 4, 4, 4]} isAnimationActive={false} />
          <ReferenceLine
            x={point.forecast}
            stroke={chartColors.amber}
            strokeWidth={2}
            strokeDasharray="4 3"
            label={{ value: "Point forecast", fill: chartColors.amber, fontSize: chartTypography.small, position: "insideTop" }}
          />
        </BarChart>
      </ResponsiveContainer>
      <div className="chart-legend">
        <span><i className="legend-swatch cyan" /> Empirical interval</span>
        <span><i className="legend-line amber" /> {point.horizonDays}-day point forecast</span>
      </div>
    </ChartPanel>
  );
}
