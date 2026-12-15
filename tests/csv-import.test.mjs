import assert from "node:assert/strict";
import test from "node:test";
import { parseHistoricalRows } from "../src/data/csvImport.ts";

const validIso3 = new Set(["MYS", "USA", "CHN"]);

test("minimal iso3,year,value input preserves zero and labels unspecified status", () => {
  const result = parseHistoricalRows(
    [
      { iso3: "MYS", year: "1900", value: "123" },
      { iso3: "USA", year: "1900", value: "0" },
      { iso3: "CHN", year: "1900", value: "" },
    ],
    { defaultIndicator: "population", validIso3, fields: ["iso3", "year", "value"] },
  );

  assert.equal(result.errors.length, 0);
  assert.equal(result.recordCount, 3);
  assert.equal(result.data?.MYS?.["1900"]?.population?.value, 123);
  assert.equal(result.data?.USA?.["1900"]?.population?.value, 0);
  assert.equal(result.data?.USA?.["1900"]?.population?.status, "unspecified");
  assert.equal(result.data?.CHN?.["1900"]?.population?.value, null);
  assert.equal(result.data?.CHN?.["1900"]?.population?.status, "missing");
  assert.match(result.warnings[0] ?? "", /2 条数值记录/);
});

test("extended input retains indicator, unit, source, and status by year", () => {
  const result = parseHistoricalRows(
    [
      {
        iso3: "MYS",
        year: "1950",
        indicator: "gdp_per_capita",
        value: "1540",
        unit: "international-$ in 2011 prices",
        source: "Course source",
        status: "estimated",
      },
      {
        iso3: "MYS",
        year: "2004",
        indicator: "co2_emissions",
        value: "177.51",
        unit: "million tonnes CO2",
        source: "Course source",
        status: "observed",
      },
    ],
    {
      defaultIndicator: "population",
      validIso3,
      fields: ["iso3", "year", "indicator", "value", "unit", "source", "status"],
    },
  );

  assert.equal(result.errors.length, 0);
  assert.deepEqual(result.years, [1950, 2004]);
  assert.deepEqual(result.indicators.sort(), ["co2_emissions", "gdp_per_capita"]);
  assert.equal(result.data?.MYS?.["1950"]?.gdp_per_capita?.source, "Course source");
  assert.equal(result.data?.MYS?.["2004"]?.co2_emissions?.status, "observed");
});

test("invalid units, years, ISO3 codes, statuses, and duplicates reject the import", () => {
  const result = parseHistoricalRows(
    [
      { iso3: "MYS", year: "2004", indicator: "population", value: "10", unit: "millions" },
      { iso3: "ZZZ", year: "1899", indicator: "population", value: "10" },
      { iso3: "USA", year: "2004", indicator: "population", value: "", status: "observed" },
      { iso3: "CHN", year: "2004", indicator: "population", value: "10" },
      { iso3: "CHN", year: "2004", indicator: "population", value: "11" },
    ],
    {
      defaultIndicator: "population",
      validIso3,
      fields: ["iso3", "year", "indicator", "value", "unit", "status"],
    },
  );

  assert.equal(result.data, null);
  assert.ok(result.errors.some((error) => error.field === "unit"));
  assert.ok(result.errors.some((error) => error.field === "iso3"));
  assert.ok(result.errors.some((error) => error.field === "year"));
  assert.ok(result.errors.some((error) => error.field === "status"));
  assert.ok(result.errors.some((error) => error.field === "record"));
});
