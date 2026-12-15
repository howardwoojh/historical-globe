import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregateDashboardValues,
  buildTrendYears,
  normalizedSeries,
  percentChange,
} from "../src/components/prototype/globeDashboard.ts";

test("dashboard totals additive metrics without changing source values", () => {
  const entries = [{ value: 12 }, { value: 8 }, { value: 5 }];
  assert.equal(aggregateDashboardValues("population", entries), 25);
  assert.equal(aggregateDashboardValues("co2_emissions", entries), 25);
  assert.deepEqual(entries, [{ value: 12 }, { value: 8 }, { value: 5 }]);
});

test("dashboard uses population weighted GDP per capita", () => {
  const value = aggregateDashboardValues("gdp_per_capita", [
    { value: 100, weight: 1 },
    { value: 400, weight: 3 },
  ]);
  assert.equal(value, 325);
});

test("trend years remain inside the historical range", () => {
  assert.deepEqual(buildTrendYears(1904, 1900, 14), [1900, 1901, 1902, 1903, 1904]);
  assert.equal(buildTrendYears(2004, 1900, 14).at(0), 1991);
  assert.equal(buildTrendYears(2004, 1900, 14).at(-1), 2004);
});

test("change and normalized series are stable for dashboard motion", () => {
  assert.equal(percentChange(110, 100), 10);
  assert.equal(percentChange(10, 0), null);
  assert.deepEqual(normalizedSeries([5, 10, 15]), [0, 0.5, 1]);
  assert.deepEqual(normalizedSeries([4, 4]), [0.5, 0.5]);
});
