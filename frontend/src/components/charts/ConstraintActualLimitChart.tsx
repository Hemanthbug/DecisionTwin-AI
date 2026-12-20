import type { ConstraintCheck } from "../../engine/explainability";
import { formatCurrency, formatNumber } from "../../utils/format";
import ChartPanel from "./ChartPanel";
import { constraintPosition } from "./visualizationData";

function formatValue(value: number, unit: string): string {
  if (unit === "USD") return formatCurrency(value);
  if (unit === "percentage points") return `${formatNumber(value, 2)}%`;
  return `${formatNumber(value, 2)} units`;
}

function explanation(check: ConstraintCheck): string {
  if (check.actual === null || check.gap === null) {
    return `${check.name}: actual value is unavailable, so the constraint cannot be verified.`;
  }

  if (check.satisfied) {
    const headroom = check.direction === "maximum"
      ? check.limit - check.actual
      : check.actual - check.limit;
    return check.direction === "maximum"
      ? `${check.name}: actual ${formatValue(check.actual, check.unit)} is within the maximum of ${formatValue(check.limit, check.unit)}, with ${formatValue(Math.max(0, headroom), check.unit)} headroom.`
      : `${check.name}: actual ${formatValue(check.actual, check.unit)} meets the minimum of ${formatValue(check.limit, check.unit)}, with ${formatValue(Math.max(0, headroom), check.unit)} above the limit.`;
  }

  return check.direction === "maximum"
    ? `${check.name}: actual ${formatValue(check.actual, check.unit)} exceeds the maximum of ${formatValue(check.limit, check.unit)} by ${formatValue(check.gap, check.unit)}.`
    : `${check.name}: actual ${formatValue(check.actual, check.unit)} is below the minimum of ${formatValue(check.limit, check.unit)} by ${formatValue(check.gap, check.unit)}.`;
}

export default function ConstraintActualLimitChart({
  checks,
}: {
  checks: ConstraintCheck[];
}) {
  const summary = checks.map(check =>
    `${check.name}: ${check.actual === null ? "unavailable" : `${formatValue(check.actual, check.unit)}; limit ${formatValue(check.limit, check.unit)}; ${check.satisfied ? "satisfied" : "violated"}`}`
  ).join(". ");

  return (
    <ChartPanel
      title="Candidate performance against constraints"
      exportData={checks}
      description="Each track is scaled independently; values retain their own units"
      ariaLabel={`Constraint comparison. ${summary}`}
      visualRole="group"
      className="chart-panel-embedded"
      emptyMessage={checks.length === 0 ? "Run the optimizer to compare a candidate with its constraints." : undefined}
    >
      <div className="constraint-chart">
        {checks.map(check => {
          const positions = check.actual === null
            ? null
            : constraintPosition(check.actual, check.limit);

          return (
            <article
              className={`constraint-item ${check.actual === null ? "unavailable" : check.satisfied ? "satisfied" : "violated"}`}
              key={check.name}
            >
              <div className="constraint-item-heading">
                <strong>{check.name}</strong>
                <span className={`constraint-status ${check.actual === null ? "unknown" : check.satisfied ? "good" : "bad"}`}>
                  {check.actual === null ? "Unavailable" : check.satisfied ? "Satisfied" : "Violated"}
                </span>
              </div>
              <div
                className="constraint-track"
                role="img"
                aria-label={`${check.name}: actual ${check.actual === null ? "unavailable" : formatValue(check.actual, check.unit)}, limit ${formatValue(check.limit, check.unit)}, ${check.actual === null ? "unavailable" : check.satisfied ? "satisfied" : "violated"}`}
              >
                {positions && (
                  <span
                    className={`constraint-marker actual ${check.satisfied ? "good" : "bad"}`}
                    style={{ left: Math.min(positions.actualPct,positions.zeroPct)+"%",
                      width: Math.abs(positions.actualPct-positions.zeroPct)+"%" }}
                    title={`Actual: ${formatValue(check.actual!, check.unit)}`}
                  />
                )}
                <span
                  className="constraint-marker limit"
                  style={{ left: (positions ?? constraintPosition(0,check.limit)).limitPct+"%" }}
                  title={`Limit: ${formatValue(check.limit, check.unit)}`}
                />
              </div>
              <div className="constraint-values">
                <span>Actual: <strong>{check.actual === null ? "N/A" : formatValue(check.actual, check.unit)}</strong></span>
                <span>{check.direction === "maximum" ? "Maximum" : "Minimum"}: <strong>{formatValue(check.limit, check.unit)}</strong></span>
              </div>
              <p>{explanation(check)}</p>
            </article>
          );
        })}
      </div>
      <div className="chart-legend">
        <span><i className="legend-marker good" /> Satisfied actual</span>
        <span><i className="legend-marker bad" /> Violated actual</span>
        <span><i className="legend-line muted" /> Constraint limit</span>
      </div>
    </ChartPanel>
  );
}
