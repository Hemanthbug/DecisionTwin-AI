import { useMemo } from "react";
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

import type { EvaluatedCandidate, OptimizationResult } from "../../engine/optimizer";
import { formatCurrency, formatPercent } from "../../utils/format";
import ChartPanel, {
  chartColors,
  chartHeights,
  chartTooltipStyle,
  chartTypography,
} from "./ChartPanel";
import { buildOptimizerPlot } from "./visualizationData";

export default function OptimizerScatterChart({
  result,
  baseline,
  maximumLossProbability,
}: {
  result: OptimizationResult;
  baseline: EvaluatedCandidate;
  maximumLossProbability: number;
}) {
  const plot = useMemo(
    () => buildOptimizerPlot(result, baseline),
    [result, baseline]
  );

  return (
    <ChartPanel
      title="Strategy trade-off map"
      description="Expected weekly profit versus probability of loss · evaluated strategies"
      ariaLabel={`Scatter plot of ${result.candidate_count} evaluated strategies, separated into ${result.feasible_candidate_count} feasible and ${result.candidate_count - result.feasible_candidate_count} infeasible candidates. Baseline and diagnostic candidates are marked separately.`}
      emptyMessage={result.candidate_count === 0 ? "No evaluated strategies fall within the current search bounds." : undefined}
    >
      <ResponsiveContainer width="100%" height={chartHeights.optimizer}>
        <ScatterChart margin={{ top: 10, right: 18, bottom: 24, left: 10 }}>
          <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="x"
            name="Probability of loss"
            unit="%"
            domain={[0, 100]}
            stroke={chartColors.muted}
            fontSize={chartTypography.small}
            tickLine={false}
            axisLine={false}
            label={{ value: "Probability of loss (%) · lower is better", position: "insideBottom", offset: -14, fill: chartColors.muted, fontSize: chartTypography.axis }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name="Expected profit"
            stroke={chartColors.muted}
            fontSize={chartTypography.small}
            tickFormatter={value => formatCurrency(Number(value), 0)}
            tickLine={false}
            axisLine={false}
            width={74}
            label={{ value: "Expected profit (GBP)", angle: -90, position: "insideLeft", fill: chartColors.muted, fontSize: chartTypography.axis }}
          />
          <ZAxis range={[48, 48]} />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            formatter={(_value, _name, item) => {
              const point = item.payload as (typeof plot.feasible)[number];
              return [
                `${formatCurrency(point.y)} · loss ${formatPercent(point.x)} · price ${formatCurrency(point.sellingPrice)} · reorder ${point.reorderQuantity} units`,
                point.feasible ? "Feasible strategy" : "Infeasible strategy",
              ];
            }}
            contentStyle={chartTooltipStyle}
          />
          <ReferenceLine
            x={maximumLossProbability}
            stroke={chartColors.amber}
            strokeDasharray="5 4"
            label={{ value: "Loss limit", fill: chartColors.amber, fontSize: chartTypography.small, position: "insideTopRight" }}
          />
          <Scatter
            name="Feasible evaluated strategies"
            data={plot.feasible}
            fill={chartColors.blue}
            shape="circle"
            isAnimationActive={false}
          />
          <Scatter
            name="Infeasible evaluated strategies"
            data={plot.infeasible}
            fill={chartColors.red}
            shape="cross"
            isAnimationActive={false}
          />
          <Scatter
            name="Current baseline"
            data={plot.baseline}
            fill={chartColors.amber}
            shape="diamond"
            isAnimationActive={false}
          />
          <Scatter
            name="Best diagnostic candidate"
            data={plot.diagnostic}
            fill={chartColors.violet}
            shape="star"
            isAnimationActive={false}
          />
          {plot.recommendation.length > 0 && (
            <Scatter
              name="Feasible recommendation"
              data={plot.recommendation}
              fill={chartColors.green}
              shape="triangle"
              isAnimationActive={false}
            />
          )}
        </ScatterChart>
      </ResponsiveContainer>
      <div className="chart-legend">
        <span><i className="legend-swatch blue" /> Feasible strategy</span>
        <span><i className="legend-cross red" /> Infeasible strategy</span>
        <span><i className="legend-diamond amber" /> Current baseline</span>
        <span><i className="legend-star violet" /> Diagnostic candidate</span>
        {plot.recommendation.length > 0 && (
          <span><i className="legend-triangle green" /> Feasible recommendation</span>
        )}
      </div>
      {!result.recommendation && (
        <p className="warning-message">
          The diagnostic marker is not a recommendation because no candidate satisfies every constraint.
        </p>
      )}
    </ChartPanel>
  );
}
