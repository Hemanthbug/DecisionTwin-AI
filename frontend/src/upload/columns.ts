/*
 * Column roles, header auto-detection and date parsing for uploads.
 */

export type ColumnRole =
  | "date"
  | "product"
  | "name"
  | "quantity"
  | "price"
  | "revenue"
  | "invoice";

export type ColumnMapping = Record<ColumnRole, number | null>;

export type DateFormat = "auto" | "ymd" | "mdy" | "dmy";

export const roleInfo: Record<
  ColumnRole,
  { label: string; required: boolean; help: string }
> = {
  date: {
    label: "Date",
    required: true,
    help: "Transaction or sales date. A time part is ignored.",
  },
  product: {
    label: "Product ID",
    required: true,
    help: "SKU, stock code or any stable product identifier.",
  },
  quantity: {
    label: "Quantity",
    required: true,
    help: "Units sold. Negative values are treated as cancellations.",
  },
  price: {
    label: "Unit price",
    required: false,
    help: "Selling price per unit. Needed unless revenue is given.",
  },
  revenue: {
    label: "Revenue",
    required: false,
    help: "Sales value for the row. Used when unit price is missing.",
  },
  name: {
    label: "Product name",
    required: false,
    help: "Description shown in the dashboard.",
  },
  invoice: {
    label: "Invoice",
    required: false,
    help: "Invoices starting with “C” are counted as cancellations.",
  },
};

export const roles = Object.keys(roleInfo) as ColumnRole[];

const synonyms: Record<ColumnRole, string[]> = {
  date: [
    "invoicedate", "date", "orderdate", "salesdate", "saledate",
    "transactiondate", "day", "datetime", "timestamp", "orderdatetime",
  ],
  product: [
    "stockcode", "productid", "sku", "itemid", "productcode", "itemcode",
    "product", "item", "articleid", "article", "upc", "code",
  ],
  name: [
    "description", "productname", "itemname", "name", "title",
    "productdescription", "itemdescription",
  ],
  quantity: [
    "quantity", "qty", "units", "unitssold", "unitsold", "quantitysold",
    "sales", "salesunits", "volume", "count",
  ],
  price: [
    "price", "unitprice", "sellingprice", "priceperunit", "saleprice",
    "rate",
  ],
  revenue: [
    "revenue", "salesvalue", "grosssales", "amount", "total", "totalprice",
    "linetotal", "grosssalesvalue", "turnover", "salesamount", "value",
  ],
  invoice: [
    "invoice", "invoiceno", "invoicenumber", "orderid", "ordernumber",
    "transactionid", "receipt", "receiptid",
  ],
};

function normalizeHeader(header: string) {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function detectColumns(headers: string[]): ColumnMapping {
  const normalized = headers.map(normalizeHeader);
  const mapping = Object.fromEntries(
    roles.map(role => [role, null])
  ) as ColumnMapping;
  const used = new Set<number>();

  // Exact synonym matches first, in priority order, then partial matches.
  for (const pass of ["exact", "partial"] as const) {
    for (const role of roles) {
      if (mapping[role] !== null) continue;

      for (const synonym of synonyms[role]) {
        const index = normalized.findIndex((header, position) =>
          !used.has(position)
          && (pass === "exact"
            ? header === synonym
            : synonym.length >= 4 && header.includes(synonym))
        );

        if (index >= 0) {
          mapping[role] = index;
          used.add(index);
          break;
        }
      }
    }
  }

  return mapping;
}

export function mappingProblems(mapping: ColumnMapping): string[] {
  const problems: string[] = [];

  for (const role of roles) {
    if (roleInfo[role].required && mapping[role] === null) {
      problems.push(`Choose the ${roleInfo[role].label.toLowerCase()} column.`);
    }
  }

  if (mapping.price === null && mapping.revenue === null) {
    problems.push("Choose a unit price or revenue column.");
  }

  const chosen = roles
    .map(role => mapping[role])
    .filter((value): value is number => value !== null);

  if (new Set(chosen).size !== chosen.length) {
    problems.push("Each column can only be used once.");
  }

  return problems;
}

/* ---------------- Dates ---------------- */

const DAY_MS = 86_400_000;

function toIsoDay(year: number, month: number, day: number): string | null {
  if (year < 100) year += year >= 70 ? 1900 : 2000;
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);

  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    return null;
  }

  return date.toISOString().slice(0, 10);
}

/** Infer whether slash/dot dates are month-first or day-first. */
export function detectDateFormat(samples: string[]): Exclude<DateFormat, "auto"> {
  let dayFirst = 0;
  let monthFirst = 0;

  for (const raw of samples) {
    const value = raw.trim();
    if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(value)) return "ymd";

    const match = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/);
    if (!match) continue;

    const first = Number(match[1]);
    const second = Number(match[2]);
    if (first > 12) dayFirst += 1;
    if (second > 12) monthFirst += 1;
  }

  return dayFirst > monthFirst ? "dmy" : "mdy";
}

export function parseDate(
  raw: string,
  format: Exclude<DateFormat, "auto">
): string | null {
  const value = raw.trim();
  if (!value) return null;

  let match = value.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (match) {
    return toIsoDay(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  match = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (match) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const year = Number(match[3]);
    return format === "dmy"
      ? toIsoDay(year, b, a)
      : toIsoDay(year, a, b);
  }

  // Excel serial dates (days since 1899-12-30).
  if (/^\d{5}(\.\d+)?$/.test(value)) {
    const serial = Math.floor(Number(value));
    const date = new Date(Date.UTC(1899, 11, 30) + serial * DAY_MS);
    return date.toISOString().slice(0, 10);
  }

  return null;
}

export function parseNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  let value = raw.trim();
  if (!value) return null;

  // Strip currency symbols, spaces and thousands separators.
  value = value.replace(/[£$€¥₹\s]/g, "");

  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(value)) {
    // European format: 1.234,56
    value = value.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d+,\d+$/.test(value)) {
    value = value.replace(",", ".");
  } else {
    value = value.replace(/,/g, "");
  }

  if (/^\(.*\)$/.test(value)) value = `-${value.slice(1, -1)}`;

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function addDays(isoDate: string, days: number): string {
  const time = Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS;
  return new Date(time).toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): number {
  return Math.round(
    (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS
  );
}
