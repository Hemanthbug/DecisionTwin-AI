import type { CSSProperties } from "react";

export const chartColors = {
  blue: "var(--chart-blue)",
  cyan: "var(--chart-cyan)",
  green: "var(--chart-green)",
  amber: "var(--chart-amber)",
  red: "var(--chart-red)",
  violet: "var(--chart-violet)",
  muted: "var(--chart-muted)",
  grid: "var(--chart-grid)",
} as const;

export const chartTypography = {
  compact: 9,
  small: 10,
  axis: 11,
} as const;

export const chartHeights = {
  history: 225,
  comparison: 215,
  forecast: 190,
  riskHistogram: 240,
  riskDonut: 190,
  waterfall: 290,
  optimizer: 340,
  sensitivity: 300,
  inventory: 280,
} as const;

export const chartTooltipStyle: CSSProperties = {
  background: "var(--chart-tooltip-background)",
  border: "1px solid var(--chart-tooltip-border)",
  borderRadius: "var(--radius-small)",
  color: "var(--text-primary)",
};
