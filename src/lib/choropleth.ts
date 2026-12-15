import { quantile, range } from "d3-array";
import { scaleQuantile, scaleQuantize, type ScaleQuantile, type ScaleQuantize } from "d3-scale";
import { METRICS, type MetricId } from "@/data/metrics";

export const CHORO_COLORS = [
  "var(--color-choro-1)",
  "var(--color-choro-2)",
  "var(--color-choro-3)",
  "var(--color-choro-4)",
  "var(--color-choro-5)",
  "var(--color-choro-6)",
  "var(--color-choro-7)",
] as const;

export const CLASS_COUNT = CHORO_COLORS.length;

export type ChoroplethScale = {
  metric: MetricId;
  values: number[];
  colorOf: (value: number | null | undefined) => string;
  classIndex: (value: number | null | undefined) => number | null;
  breaks: { min: number; max: number; color: string }[];
  min: number;
  max: number;
  median: number;
};

export function buildScale(
  metric: MetricId,
  inputValues: Array<number | null | undefined>,
): ChoroplethScale {
  const values = inputValues
    .filter((value): value is number => value != null && Number.isFinite(value))
    .sort((a, b) => a - b);
  const scaleValues = values.length ? values : [0, 1];
  const def = METRICS[metric];
  const min = values[0] ?? 0;
  const max = values[values.length - 1] ?? 1;
  const median = quantile(values, 0.5) ?? 0;

  let scale: ScaleQuantile<string, string> | ScaleQuantize<string, string>;
  if (def.scale === "quantize") {
    scale = scaleQuantize<string, string>()
      .domain([min, max])
      .range([...CHORO_COLORS]);
  } else {
    scale = scaleQuantile<string, string>()
      .domain(scaleValues)
      .range([...CHORO_COLORS]);
  }

  const thresholds =
    "quantiles" in scale
      ? (scale as ScaleQuantile<string, string>).quantiles()
      : (scale as ScaleQuantize<string, string>).thresholds();
  const edges = [min, ...thresholds, max];
  const breaks = range(CLASS_COUNT).map((index) => ({
    min: edges[index] ?? min,
    max: edges[index + 1] ?? max,
    color: CHORO_COLORS[index] ?? CHORO_COLORS[0],
  }));

  const colorOf = (value: number | null | undefined) => {
    if (value == null || !Number.isFinite(value)) return "var(--color-choro-empty)";
    return scale(value);
  };
  const classIndex = (value: number | null | undefined) => {
    if (value == null || !Number.isFinite(value)) return null;
    const color = scale(value);
    const index = CHORO_COLORS.indexOf(color as (typeof CHORO_COLORS)[number]);
    return index === -1 ? null : index;
  };

  return { metric, values, colorOf, classIndex, breaks, min, max, median };
}

export function formatMetricValue(metric: MetricId, value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "暂无数据";

  if (metric === "population") {
    const absolute = Math.abs(value);
    if (absolute >= 100_000_000) return `${(value / 100_000_000).toFixed(2)} 亿人`;
    if (absolute >= 10_000) return `${(value / 10_000).toFixed(1)} 万人`;
    return `${Math.round(value).toLocaleString("zh-CN")} 人`;
  }

  if (metric === "gdp_per_capita") {
    return `${Math.round(value).toLocaleString("zh-CN")} 国际元`;
  }

  const decimals = Math.abs(value) < 0.01 && value !== 0 ? 3 : METRICS[metric].decimals;
  return `${value.toLocaleString("zh-CN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} 百万吨 CO₂`;
}
