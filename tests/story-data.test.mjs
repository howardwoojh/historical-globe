import assert from "node:assert/strict";
import test from "node:test";
import { buildStorySeries } from "../src/data/story.ts";

const dataset = {
  schemaVersion: "test",
  yearRange: { start: 1900, end: 1902 },
  missingValuePolicy: "No substitution",
  indicators: {
    population: { unit: "people", status: "estimated" },
    gdp_per_capita: { unit: "international-$ in 2011 prices", status: "estimated" },
    co2_emissions: { unit: "million tonnes CO2", status: "estimated" },
  },
  values: {
    AAA: {
      "1900": { population: 10 },
      "1902": { population: 12 },
    },
    BBB: {
      "1900": { population: 20 },
      "1901": { population: 0 },
      "1902": { population: 22 },
    },
  },
};

test("story series preserves every year, missing values, and numeric zero", () => {
  const rows = buildStorySeries(dataset, "population", ["AAA", "BBB"]);

  assert.deepEqual(rows, [
    { year: 1900, AAA: 10, BBB: 20 },
    { year: 1901, AAA: null, BBB: 0 },
    { year: 1902, AAA: 12, BBB: 22 },
  ]);
});
