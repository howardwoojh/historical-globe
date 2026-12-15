import type { MetricId } from "@/data/metrics";

export type DashboardDatum = {
  value: number;
  weight?: number | null;
};

export function aggregateDashboardValues(
  metric: MetricId,
  entries: readonly DashboardDatum[],
): number | null {
  const valid = entries.filter(
    (entry) =>
      Number.isFinite(entry.value) && (entry.weight == null || Number.isFinite(entry.weight)),
  );
  if (!valid.length) return null;

  if (metric !== "gdp_per_capita") {
    return valid.reduce((sum, entry) => sum + entry.value, 0);
  }

  const weighted = valid.filter((entry) => (entry.weight ?? 0) > 0);
  if (weighted.length) {
    const totalWeight = weighted.reduce((sum, entry) => sum + (entry.weight ?? 0), 0);
    return (
      weighted.reduce((sum, entry) => sum + entry.value * (entry.weight ?? 0), 0) / totalWeight
    );
  }

  return valid.reduce((sum, entry) => sum + entry.value, 0) / valid.length;
}

export function buildTrendYears(year: number, startYear = 1900, count = 14): number[] {
  const safeCount = Math.max(1, Math.floor(count));
  const first = Math.max(startYear, year - safeCount + 1);
  return Array.from({ length: year - first + 1 }, (_, index) => first + index);
}

export function percentChange(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function normalizedSeries(values: readonly number[]): number[] {
  if (!values.length) return [];
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const span = maximum - minimum;
  if (span === 0) return values.map(() => 0.5);
  return values.map((value) => (value - minimum) / span);
}
