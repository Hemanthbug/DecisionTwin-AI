import type { HistoricalObservation } from "../types";

export function forecastNextWeek(
  history: HistoricalObservation[]
): number {

  const recent = [...history]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-28);

  if (recent.length !== 28) {
    throw new Error(
      "At least 28 historical days are required."
    );
  }

  for (let i = 0; i < recent.length; i++) {

    const row = recent[i];

    if (
      !Number.isFinite(row.units_sold)
      || row.units_sold < 0
    ) {
      throw new Error("Invalid historical sales.");
    }

    if (i > 0) {

      const difference =
        Date.parse(row.date)
        - Date.parse(recent[i - 1].date);

      if (difference !== 86400000) {
        throw new Error(
          "Historical sales contain calendar gaps."
        );
      }
    }
  }

  const total = recent.reduce(
    (sum, row) => sum + row.units_sold,
    0
  );

  return total / 28 * 7;
}
