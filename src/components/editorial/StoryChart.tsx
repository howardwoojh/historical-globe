import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HistoricalDataset } from "@/data/historical";
import type { MetricId } from "@/data/metrics";
import { buildStorySeries, type StoryChapterConfig } from "@/data/story";
import { formatMetricValue } from "@/lib/choropleth";
import { cn } from "@/lib/utils";

const SERIES_COLORS = [
  "var(--color-choro-7)",
  "var(--color-choro-5)",
  "var(--color-muted-foreground)",
] as const;

function formatAxisValue(metric: MetricId, value: number): string {
  if (metric === "population") {
    if (Math.abs(value) >= 100_000_000) return `${(value / 100_000_000).toFixed(1)}亿`;
    if (Math.abs(value) >= 10_000) return `${Math.round(value / 10_000)}万`;
    return Math.round(value).toLocaleString("zh-CN");
  }
  if (metric === "gdp_per_capita")
    return value >= 10_000 ? `${(value / 10_000).toFixed(1)}万` : Math.round(value).toString();
  return value >= 10_000 ? `${(value / 10_000).toFixed(1)}万` : Math.round(value).toString();
}

export function StoryChart({
  chapter,
  historicalData,
  dataError,
}: {
  chapter: StoryChapterConfig;
  historicalData: HistoricalDataset | null;
  dataError?: string | null;
}) {
  const [activeCountries, setActiveCountries] = useState(
    () => new Set(chapter.countries.map((country) => country.iso3)),
  );
  const data = useMemo(
    () =>
      buildStorySeries(
        historicalData,
        chapter.metric,
        chapter.countries.map((country) => country.iso3),
      ),
    [chapter, historicalData],
  );

  const toggleCountry = (iso3: string) => {
    setActiveCountries((current) => {
      const next = new Set(current);
      if (next.has(iso3)) {
        if (next.size > 1) next.delete(iso3);
      } else {
        next.add(iso3);
      }
      return next;
    });
  };

  if (dataError) {
    return (
      <div role="alert" className="border-t border-border py-16 text-sm text-destructive">
        历史序列无法加载，请刷新页面后重试。
      </div>
    );
  }

  if (!historicalData) {
    return (
      <div
        role="status"
        className="border-t border-border py-8"
        aria-label={`正在加载${chapter.title}图表`}
      >
        <div className="h-[20rem] animate-pulse bg-secondary/45 md:h-[27rem]" />
        <p className="mt-4 text-sm text-muted-foreground">正在加载历史序列…</p>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <div className="mb-5 flex flex-wrap gap-2" aria-label={`${chapter.title}图表序列`}>
        {chapter.countries.map((country, index) => {
          const active = activeCountries.has(country.iso3);
          return (
            <button
              key={country.iso3}
              type="button"
              aria-pressed={active}
              onClick={() => toggleCountry(country.iso3)}
              className={cn(
                "flex items-center gap-2 rounded-sm border px-3 py-2 text-sm transition-[border-color,color,opacity,transform] active:scale-[0.98]",
                active
                  ? "border-foreground/35 text-foreground"
                  : "border-border text-muted-foreground opacity-60",
              )}
            >
              <span
                className="h-0.5 w-5"
                aria-hidden="true"
                style={{ backgroundColor: SERIES_COLORS[index] }}
              />
              {country.name}
            </button>
          );
        })}
      </div>
      <div
        className="h-[20rem] w-full md:h-[27rem]"
        role="img"
        aria-label={`${chapter.countries.map((country) => country.name).join("、")}在 1900—2004 年间的${chapter.title}变化；缺失值以折线空隙表示。`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 2 }}>
            <CartesianGrid vertical={false} stroke="var(--color-border)" />
            <XAxis
              dataKey="year"
              tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
              tickLine={false}
              axisLine={{ stroke: "var(--color-border)" }}
              minTickGap={28}
            />
            <YAxis
              width={56}
              tickFormatter={(value: number) => formatAxisValue(chapter.metric, value)}
              tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--color-popover)",
                border: "1px solid var(--color-border)",
                borderRadius: "4px",
                color: "var(--color-popover-foreground)",
                fontSize: "12px",
              }}
              labelStyle={{ color: "var(--color-muted-foreground)", marginBottom: "6px" }}
              formatter={(value: number, name: string) => [
                formatMetricValue(chapter.metric, value),
                name,
              ]}
            />
            {chapter.countries.map((country, index) =>
              activeCountries.has(country.iso3) ? (
                <Line
                  key={country.iso3}
                  type="monotone"
                  dataKey={country.iso3}
                  name={country.name}
                  connectNulls={false}
                  stroke={SERIES_COLORS[index]}
                  strokeWidth={index === 0 ? 2.5 : 1.8}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              ) : null,
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        单位：{chapter.unit}。缺失年份会在折线中保留为空隙。
      </p>
    </div>
  );
}
