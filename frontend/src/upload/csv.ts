/*
 * Small RFC 4180 CSV parser.
 *
 * Handles quoted fields, escaped quotes (""), embedded delimiters and
 * line breaks, CRLF/LF endings and a leading UTF-8 byte-order mark.
 * The delimiter (comma, semicolon, tab or pipe) is detected from the
 * header line when not given.
 */

export interface ParsedTable {
  headers: string[];
  rows: string[][];
  delimiter: string;
}

const CANDIDATE_DELIMITERS = [",", ";", "\t", "|"];

export function detectDelimiter(text: string): string {
  const firstLine = text.slice(0, 10_000).split(/\r?\n/, 1)[0] ?? "";

  let best = ",";
  let bestCount = 0;

  for (const delimiter of CANDIDATE_DELIMITERS) {
    // Ignore delimiters that only appear inside quoted header names.
    const unquoted = firstLine.replace(/"[^"]*"/g, "");
    const count = unquoted.split(delimiter).length - 1;
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }

  return best;
}

export function parseCsv(input: string, delimiter?: string): ParsedTable {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const sep = delimiter ?? detectDelimiter(text);

  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  const length = text.length;

  while (i < length) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }

    if (char === '"' && field.length === 0) {
      inQuotes = true;
      i += 1;
      continue;
    }

    if (char === sep) {
      row.push(field);
      field = "";
      i += 1;
      continue;
    }

    if (char === "\n" || char === "\r") {
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") records.push(row);
      row = [];
      i += char === "\r" && text[i + 1] === "\n" ? 2 : 1;
      continue;
    }

    field += char;
    i += 1;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== "") records.push(row);
  }

  if (records.length === 0) {
    throw new Error("The file is empty.");
  }

  const headers = records[0].map(header => header.trim());

  if (headers.length < 2) {
    throw new Error(
      "Could not find separate columns. Save the file as CSV with a header row."
    );
  }

  return { headers, rows: records.slice(1), delimiter: sep };
}

export function toCsv(rows: (string | number | null)[][]): string {
  return rows
    .map(row =>
      row
        .map(value => {
          const text = value === null ? "" : String(value);
          return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(",")
    )
    .join("\n");
}
