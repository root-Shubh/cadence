/** Port of CsvExport.kt, CsvImport.kt and the merge rule. Same header, same error wording. */

export interface CsvDailyRow {
  readonly dateIso: string;
  readonly steps: number;
  readonly distanceM: number;
  readonly bmrKcal: number;
  readonly rmrKcal: number;
  readonly activeKcal: number;
  readonly totalKcal: number;
}

export interface CsvImportResult {
  readonly rows: CsvDailyRow[];
  /** Skipped rows, as "Line N: reason". */
  readonly errors: string[];
}

const HEADER = ["date", "steps", "distance_m", "bmr_kcal", "rmr_kcal", "active_kcal", "total_kcal"];
const CRLF = "\r\n";
const DECIMAL = /^[+-]?((\d+\.?\d*|\.\d+)([eE][+-]?\d+)?|Infinity)$/;

/** True for a real calendar date written yyyy-MM-dd. */
export function isIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  d.setUTCFullYear(year); // years 0-99 would otherwise map to 1900-1999
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function requireIsoDate(value: string): void {
  if (!isIsoDate(value)) throw new RangeError(`Invalid date (expected yyyy-MM-dd): ${value}`);
}

/** RFC 4180: quote fields holding comma, quote, CR or LF; double internal quotes. */
export function escapeCsv(field: string): string {
  return /[,"\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field;
}

/** Sorts by date (ISO strings sort correctly); a repeated date keeps the later row. */
function byDate(rows: readonly CsvDailyRow[]): CsvDailyRow[] {
  const map = new Map<string, CsvDailyRow>();
  for (const row of rows) map.set(row.dateIso, row);
  return [...map.values()].sort((a, b) => (a.dateIso < b.dateIso ? -1 : a.dateIso > b.dateIso ? 1 : 0));
}

/** Two decimals, rounding half away from zero like Java's %.2f on the decimal expansion. */
function fixed2(value: number): string {
  return value.toFixed(2);
}

/** Builds the daily CSV, CRLF line endings. An empty list yields only the header. */
export function buildDailyCsv(rows: readonly CsvDailyRow[]): string {
  for (const row of rows) requireIsoDate(row.dateIso);
  let out = HEADER.join(",") + CRLF;
  for (const row of byDate(rows)) {
    out +=
      [
        escapeCsv(row.dateIso),
        String(row.steps),
        fixed2(row.distanceM),
        fixed2(row.bmrKcal),
        fixed2(row.rmrKcal),
        fixed2(row.activeKcal),
        fixed2(row.totalKcal),
      ].join(",") + CRLF;
  }
  return out;
}

export function csvFileName(todayIso: string): string {
  requireIsoDate(todayIso);
  return `cadence-export-${todayIso}.csv`;
}

interface CsvRecord {
  readonly line: number;
  readonly fields: string[];
  readonly error?: string;
}

/** Splits RFC 4180 text into records, remembering the physical line each record starts on. */
function splitCsvRecords(text: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = "";
  let inQuotes = false;
  let quotedField = false;
  let line = 1;
  let recordLine = 1;
  let hasContent = false;

  const endField = () => {
    fields.push(field);
    field = "";
    quotedField = false;
  };
  const endRecord = () => {
    endField();
    if (hasContent) records.push({ line: recordLine, fields });
    fields = [];
    hasContent = false;
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        if (c === "\n") line++;
        field += c;
      }
    } else if (c === '"') {
      if (field === "" && !quotedField) {
        inQuotes = true;
        quotedField = true;
      } else {
        field += c;
      }
      hasContent = true;
    } else if (c === ",") {
      endField();
      hasContent = true;
    } else if (c === "\r" || c === "\n") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endRecord();
      line++;
      recordLine = line;
    } else {
      field += c;
      hasContent = true;
    }
  }

  if (inQuotes) records.push({ line: recordLine, fields: [], error: "unterminated quoted field" });
  else if (hasContent || field !== "" || fields.length > 0) endRecord();
  return records;
}

type RowOutcome = { row: CsvDailyRow } | { reason: string };

function parseDataRow(f: readonly string[]): RowOutcome {
  if (f.length !== HEADER.length) return { reason: `expected ${HEADER.length} fields, found ${f.length}` };
  const date = f[0]!;
  if (!isIsoDate(date)) return { reason: `invalid date '${date}' (expected yyyy-MM-dd)` };
  const stepsText = f[1]!;
  if (!/^\d+$/.test(stepsText)) return { reason: `invalid steps '${stepsText}' (expected integer >= 0)` };
  const steps = Number(stepsText);
  if (steps > 2_147_483_647) return { reason: `steps '${stepsText}' is too large` };

  const numbers: number[] = [];
  for (let index = 2; index <= 6; index++) {
    const raw = f[index]!;
    // Number() also takes "", " 1 " and "0x10"; the Kotlin app rejects those, so match decimals only.
    const value = DECIMAL.test(raw) ? Number(raw.replace(/^\+?(-?)Infinity$/, "$1Infinity")) : NaN;
    if (Number.isNaN(value)) return { reason: `invalid number '${raw}' in ${HEADER[index]}` };
    if (!Number.isFinite(value) || value < 0) {
      return { reason: `number '${raw}' in ${HEADER[index]} must be finite and >= 0` };
    }
    numbers.push(value);
  }
  return {
    row: {
      dateIso: date,
      steps,
      distanceM: numbers[0]!,
      bmrKcal: numbers[1]!,
      rmrKcal: numbers[2]!,
      activeKcal: numbers[3]!,
      totalKcal: numbers[4]!,
    },
  };
}

/**
 * Parses text in the format written by buildDailyCsv. Accepts CRLF or LF and quoted fields.
 * A missing or wrong header gives no rows and one error; invalid rows are skipped and reported.
 */
export function parseDailyCsv(text: string): CsvImportResult {
  const records = splitCsvRecords(text);
  const expected = HEADER.join(",");
  const first = records[0];
  if (!first) return { rows: [], errors: [`Missing header: expected ${expected}`] };
  if (first.error !== undefined || first.fields.join("\u0000") !== HEADER.join("\u0000")) {
    return { rows: [], errors: [`Line ${first.line}: wrong header, expected ${expected}`] };
  }
  const rows: CsvDailyRow[] = [];
  const errors: string[] = [];
  for (const record of records.slice(1)) {
    if (record.error !== undefined) {
      errors.push(`Line ${record.line}: ${record.error}`);
      continue;
    }
    const outcome = parseDataRow(record.fields);
    if ("row" in outcome) rows.push(outcome.row);
    else errors.push(`Line ${record.line}: ${outcome.reason}`);
  }
  return { rows, errors };
}

/** Imported rows replace existing rows with the same date; the result is sorted by date. */
export function mergeImported(existing: readonly CsvDailyRow[], imported: readonly CsvDailyRow[]): CsvDailyRow[] {
  return byDate([...existing, ...imported]);
}
