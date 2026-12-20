import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import ChartPanel, {
  chartColors,
  chartTooltipStyle,
  chartTypography,
} from "../components/charts/ChartPanel";
import { formatCurrency } from "../utils/format";
import type { ProductSummary } from "./pipeline";

const MAX_BARS = 12;

function shortName(name: string) {
  return name.length > 18 ? `${name.slice(0, 17)}…` : name;
}

export default function ResultsCharts({ products }: { products: ProductSummary[] }) {
  const top = products.slice(0, MAX_BARS);

  const profit = top.map(item => ({
    name: shortName(item.product_name),
    full: item.product_name,
    current: item.current_plan.expected_profit,
    recommended: item.optimizer.expected_profit ?? 0,
  }));

  const risk = top.map(item => ({
    name: shortName(item.product_name),
    full: item.product_name,
    loss: item.current_plan.probability_of_loss_pct,
  }));

  const subset = products.length > MAX_BARS ? ` · top ${MAX_BARS} of ${products.length} products` : "";

  return (
    <div className="two-column-grid">
      <ChartPanel
        title="Expected profit: default vs optimised plan"
        description={`Weighted mean of 10,000 simulated weeks${subset}`}
        ariaLabel="Grouped bar chart comparing expected profit of the default plan and the optimised plan for each product."
        exportData={profit}
      >
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={profit} margin={{ top: 8, right: 8, bottom: 48, left: 8 }}>
            <CartesianGrid stroke={chartColors.grid} vertical={false} />
            <XAxis
              dataKey="name"
              interval={0}
              angle={-35}
              textAnchor="end"
              height={60}
              tick={{ fill: chartColors.muted, fontSize: chartTypography.small }}
            />
            <YAxis
              tickFormatter={value => formatCurrency(Number(value), 0)}
              tick={{ fill: chartColors.muted, fontSize: chartTypography.small }}
              width={70}
            />
            <Tooltip
              contentStyle={chartTooltipStyle}
              formatter={value => formatCurrency(Number(value))}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.full ?? ""}
            />
            <Legend wrapperStyle={{ fontSize: chartTypography.axis }} verticalAlign="top" height={28} />
            <ReferenceLine y={0} stroke={chartColors.muted} />
            <Bar dataKey="current" name="Default plan" fill={chartColors.muted} radius={[3, 3, 0, 0]} />
            <Bar dataKey="recommended" name="Optimised plan" fill={chartColors.blue} radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ChartPanel
        title="Probability of loss · default plan"
        description={`Share of simulated weeks with negative operating profit${subset}`}
        ariaLabel="Bar chart of the probability of loss of the default plan for each product."
        exportData={risk}
      >
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={risk} margin={{ top: 36, right: 8, bottom: 48, left: 8 }}>
            <CartesianGrid stroke={chartColors.grid} vertical={false} />
            <XAxis
              dataKey="name"
              interval={0}
              angle={-35}
              textAnchor="end"
              height={60}
              tick={{ fill: chartColors.muted, fontSize: chartTypography.small }}
            />
            <YAxis
              domain={[0, 100]}
              tickFormatter={value => `${value}%`}
              tick={{ fill: chartColors.muted, fontSize: chartTypography.small }}
              width={44}
            />
            <Tooltip
              contentStyle={chartTooltipStyle}
              formatter={value => [`${Number(value).toFixed(2)}%`, "Loss probability"]}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.full ?? ""}
            />
            <ReferenceLine
              y={40}
              stroke={chartColors.red}
              strokeDasharray="4 4"
              label={{ value: "40% limit", position: "insideTopRight", fill: chartColors.red, fontSize: chartTypography.small }}
            />
            <Bar dataKey="loss" name="Loss probability" radius={[3, 3, 0, 0]}>
              {risk.map(item => (
                <Cell
                  key={item.full}
                  fill={item.loss >= 40 ? chartColors.red : item.loss >= 15 ? chartColors.amber : chartColors.green}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>
    </div>
  );
}
