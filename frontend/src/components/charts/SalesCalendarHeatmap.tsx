import { useMemo } from "react";
import ChartPanel from "./ChartPanel";
import { buildCalendarSales } from "./visualizationData";
import type { HistoricalObservation } from "../../types";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function intensity(units: number, maximum: number): string {
  if (units === 0 || maximum === 0) return "sales-heat-cell level-0";
  const share = units / maximum;
  if (share <= 0.25) return "sales-heat-cell level-1";
  if (share <= 0.5) return "sales-heat-cell level-2";
  if (share <= 0.75) return "sales-heat-cell level-3";
  return "sales-heat-cell level-4";
}

export default function SalesCalendarHeatmap({
  history,
  productName,
}: {
  history: HistoricalObservation[];
  productName: string;
}) {
  const days = useMemo(() => buildCalendarSales(history), [history]);
  const maximum = useMemo(
    () => days.reduce(
      (max, day) => Math.max(max, day.unitsSold),
      0
    ),
    [days]
  );
  const weekCount = days.reduce(
    (max, day) => Math.max(max, day.week + 1),
    0
  );

  return (
    <ChartPanel
      title="Sales activity calendar"
      description={`Recorded daily units sold · ${productName}`}
      ariaLabel={`Calendar heatmap of recorded sales units for ${productName} across ${days.length} historical days`}
      emptyMessage={days.length === 0 ? "No historical sales to display." : undefined}
    >
      <div className="heatmap-scroll">
        <div
          className="sales-heatmap"
          style={{
            gridTemplateColumns: `34px repeat(${weekCount}, minmax(13px, 1fr))`,
          }}
        >
          <span className="heatmap-corner" aria-hidden="true" />
          {weekdays.map(day => (
            <span className="heatmap-weekday" key={day}>{day}</span>
          ))}
          {days.map(day => (
            <span
              key={day.date}
              className={intensity(day.unitsSold, maximum)}
              style={{
                gridColumn: day.week + 2,
                gridRow: day.weekday + 2,
              }}
              title={`${day.date}: ${day.unitsSold.toLocaleString("en-GB")} units sold`}
              aria-label={`${day.date}: ${day.unitsSold.toLocaleString("en-GB")} units sold`}
              tabIndex={0}
            />
          ))}
        </div>
      </div>

      <div className="heatmap-legend" aria-label="Sales intensity legend">
        <span>Fewer units</span>
        <i className="level-0" aria-hidden="true" />
        <i className="level-1" aria-hidden="true" />
        <i className="level-2" aria-hidden="true" />
        <i className="level-3" aria-hidden="true" />
        <i className="level-4" aria-hidden="true" />
        <span>More units</span>
      </div>
    </ChartPanel>
  );
}
