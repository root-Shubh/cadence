import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDailyCsv, csvFileName, escapeCsv, isIsoDate, mergeImported, parseDailyCsv, type CsvDailyRow } from "./csv.ts";

// Ported from CsvExportTest.kt, CsvImportTest.kt and MergeImportTest.kt.
const header = "date,steps,distance_m,bmr_kcal,rmr_kcal,active_kcal,total_kcal";
const row = (date: string, steps = 100): CsvDailyRow => ({
  dateIso: date, steps, distanceM: 1234.5, bmrKcal: 1000.25, rmrKcal: 1100, activeKcal: 50.25, totalKcal: 1150.25,
});
const plain = (date: string, steps: number): CsvDailyRow => ({
  dateIso: date, steps, distanceM: 0, bmrKcal: 0, rmrKcal: 0, activeKcal: 0, totalKcal: 0,
});

describe("isIsoDate", () => {
  it("accepts real dates including leap days", () => {
    for (const d of ["2026-01-01", "2024-02-29", "2000-02-29", "0099-12-31"]) assert.ok(isIsoDate(d), d);
  });
  it("rejects impossible or malformed dates", () => {
    for (const d of ["2026-02-30", "2025-02-29", "1900-02-29", "2026-13-01", "2026-00-10", "2026-01-00", "2026/01/03", "26-01-03", "2026-1-3", ""]) {
      assert.ok(!isIsoDate(d), d);
    }
  });
});

describe("buildDailyCsv", () => {
  it("empty list gives only the header with CRLF", () => assert.equal(buildDailyCsv([]), `${header}\r\n`));
  it("writes two decimals and CRLF", () => {
    assert.equal(buildDailyCsv([row("2026-01-15", 5)]), `${header}\r\n2026-01-15,5,1234.50,1000.25,1100.00,50.25,1150.25\r\n`);
  });
  it("sorts by date and the last duplicate wins", () => {
    const csv = buildDailyCsv([row("2026-03-01", 3), row("2026-01-01", 1), row("2026-03-01", 33)]);
    assert.deepEqual(csv.trim().split("\r\n").slice(1).map((l) => l.split(",").slice(0, 2).join(",")), ["2026-01-01,1", "2026-03-01,33"]);
  });
  it("rejects an invalid date", () => {
    assert.throws(() => buildDailyCsv([row("2026-02-30")]), /Invalid date/);
    assert.throws(() => csvFileName("nope"), /Invalid date/);
  });
  it("file name", () => assert.equal(csvFileName("2026-12-18"), "cadence-export-2026-12-18.csv"));
  it("escaping quotes only when needed", () => {
    assert.equal(escapeCsv("abc"), "abc");
    assert.equal(escapeCsv("a,b"), '"a,b"');
    assert.equal(escapeCsv('a"b'), '"a""b"');
    assert.equal(escapeCsv("a\nb"), '"a\nb"');
  });
});

describe("parseDailyCsv", () => {
  it("round trips an export", () => {
    const rows = [row("2026-01-15", 5), row("2026-02-28", 0), row("2026-03-02", 12345)];
    assert.deepEqual(parseDailyCsv(buildDailyCsv(rows)), { rows, errors: [] });
  });
  it("round trips an empty export, header alone and LF endings", () => {
    assert.deepEqual(parseDailyCsv(buildDailyCsv([])), { rows: [], errors: [] });
    assert.deepEqual(parseDailyCsv(header), { rows: [], errors: [] });
    assert.deepEqual(parseDailyCsv(`${header}\n2026-01-01,10,1.00,2.00,3.00,4.00,5.00\n`), {
      rows: [{ dateIso: "2026-01-01", steps: 10, distanceM: 1, bmrKcal: 2, rmrKcal: 3, activeKcal: 4, totalKcal: 5 }],
      errors: [],
    });
  });
  it("missing header gives one error; wrong header gives none rows and a Line 1 error", () => {
    const empty = parseDailyCsv("");
    assert.deepEqual(empty.rows, []);
    assert.equal(empty.errors.length, 1);
    const wrong = parseDailyCsv("day,steps,distance_m,bmr_kcal,rmr_kcal,active_kcal,total_kcal\r\n2026-01-01,10,1,2,3,4,5\r\n");
    assert.deepEqual(wrong.rows, []);
    assert.equal(wrong.errors.length, 1);
    assert.ok(wrong.errors[0]!.startsWith("Line 1:"));
  });
  it("skips invalid rows and reports them with line numbers", () => {
    const text = [
      header,
      "2026-01-01,10,1,2,3,4,5",
      "2026-02-30,10,1,2,3,4,5",
      "2026/01/03,10,1,2,3,4,5",
      "2026-01-04,-1,1,2,3,4,5",
      "2026-01-05,1.5,1,2,3,4,5",
      "2026-01-06,10,NaN,2,3,4,5",
      "2026-01-07,10,1,Infinity,3,4,5",
      "2026-01-08,10,-0.5,2,3,4,5",
      "2026-01-09,10,1,2,3,4",
      "2026-01-10,10,1,2,3,4,abc",
      "2026-01-11,10,1,2,3,4,5",
    ].join("\r\n");
    const parsed = parseDailyCsv(text);
    assert.deepEqual(parsed.rows.map((r) => r.dateIso), ["2026-01-01", "2026-01-11"]);
    assert.equal(parsed.errors.length, 9);
    assert.equal(parsed.errors[0], "Line 3: invalid date '2026-02-30' (expected yyyy-MM-dd)");
    assert.ok(parsed.errors[1]!.startsWith("Line 4:"));
    assert.ok(parsed.errors.at(-1)!.startsWith("Line 11:"));
  });
  it("empty and padded numbers are errors, not zero", () => {
    const parsed = parseDailyCsv(`${header}\r\n2026-01-01,10,,2,3,4,5\r\n2026-01-02,10, 1,2,3,4,5\r\n2026-01-03,10,0x10,2,3,4,5\r\n`);
    assert.deepEqual(parsed.rows, []);
    assert.equal(parsed.errors.length, 3);
  });
  it("steps beyond a 32-bit integer are rejected", () => {
    const parsed = parseDailyCsv(`${header}\r\n2026-01-01,2147483648,1,2,3,4,5\r\n2026-01-02,2147483647,1,2,3,4,5\r\n`);
    assert.deepEqual(parsed.rows.map((r) => r.dateIso), ["2026-01-02"]);
    assert.equal(parsed.errors[0], "Line 2: steps '2147483648' is too large");
  });
  it("quoted fields with embedded newline are one record and later lines stay accurate", () => {
    const parsed = parseDailyCsv(`${header}\r\n"2026-01-01",10,"1.00",2,3,4,5\r\n"2026-01\r\n-02",10,1,2,3,4,5\r\n`);
    assert.deepEqual(parsed.rows.map((r) => r.dateIso), ["2026-01-01"]);
    assert.equal(parsed.errors.length, 1);
    assert.ok(parsed.errors[0]!.startsWith("Line 3:"));
  });
  it("escaped quote inside a quoted field is unescaped (and then fails the date check)", () => {
    const parsed = parseDailyCsv(`${header}\r\n"2026-01-01""",10,1,2,3,4,5\r\n`);
    assert.deepEqual(parsed.rows, []);
    assert.equal(parsed.errors.length, 1);
  });
  it("blank lines are ignored and an unterminated quote is reported", () => {
    assert.deepEqual(parseDailyCsv(`${header}\r\n\r\n2026-01-01,10,1,2,3,4,5\r\n\r\n`).errors, []);
    const bad = parseDailyCsv(`${header}\r\n"2026-01-01,10,1,2,3,4,5\r\n`);
    assert.deepEqual(bad.rows, []);
    assert.equal(bad.errors.length, 1);
  });
});

describe("mergeImported", () => {
  it("imported row replaces the same date", () => assert.deepEqual(mergeImported([plain("2026-01-01", 10)], [plain("2026-01-01", 99)]), [plain("2026-01-01", 99)]));
  it("adds new dates sorted", () => {
    const merged = mergeImported([plain("2026-03-01", 3), plain("2026-01-01", 1)], [plain("2026-02-01", 2)]);
    assert.deepEqual(merged.map((r) => r.steps), [1, 2, 3]);
  });
  it("empty cases", () => {
    assert.deepEqual(mergeImported([plain("2026-05-01", 5), plain("2026-04-01", 4)], []).map((r) => r.dateIso), ["2026-04-01", "2026-05-01"]);
    assert.deepEqual(mergeImported([], [plain("2026-02-02", 2), plain("2026-02-01", 1)]).map((r) => r.dateIso), ["2026-02-01", "2026-02-02"]);
    assert.deepEqual(mergeImported([], []), []);
  });
});
