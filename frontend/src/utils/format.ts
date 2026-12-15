export function formatCurrency(
  value: number,
  digits = 2
): string {

  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatNumber(
  value: number,
  digits = 0
): string {

  return new Intl.NumberFormat("en-GB", {
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatPercent(
  value: number | null,
  digits = 2
): string {

  return value === null
    ? "N/A"
    : `${value.toFixed(digits)}%`;
}

export function formatDate(value: string): string {

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}
