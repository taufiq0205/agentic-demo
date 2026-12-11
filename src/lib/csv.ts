// Spreadsheets run cells starting with these as formulas (CSV injection).
const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

function toCsvField(value: string): string {
  const safe = FORMULA_PREFIXES.some((prefix) => value.startsWith(prefix)) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** RFC 4180 CSV: every field quoted, CRLF line endings. */
export function toCsv(rows: string[][]): string {
  return rows.map((row) => row.map(toCsvField).join(",")).join("\r\n") + "\r\n";
}
