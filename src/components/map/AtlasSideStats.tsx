import { useMemo } from "react";
import { COUNTRIES, metricValue } from "@/data/countries";
import type { HistoricalDataset, ImportedHistoricalData } from "@/data/historical";
import { METRICS, type MetricId } from "@/data/metrics";
import { countryNameZh } from "@/data/localization";

type AtlasSideStatsProps = {
  metric: MetricId;
  year: number;
  historicalData: HistoricalDataset | null;
  customData: ImportedHistoricalData | null;
};

function formatRankValue(metric: MetricId, value: number) {
  if (metric === "population") {
    if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(2)} 亿`;
    if (value >= 10_000) return `${(value / 10_000).toFixed(1)} 万`;
    return Math.round(value).toLocaleString("zh-CN");
  }
  if (metric === "gdp_per_capita") return `${Math.round(value).toLocaleString("zh-CN")} 国际元`;
  return `${value.toLocaleString("zh-CN", { maximumFractionDigits: 2 })} 百万吨`;
}

export function AtlasSideStats({ metric, year, historicalData, customData }: AtlasSideStatsProps) {
  const snapshot = useMemo(() => {
    const available = COUNTRIES.flatMap((country) => {
      const value = metricValue(country, metric, year, historicalData, customData);
      return value == null ? [] : [{ country, value }];
    });
    const ranked = [...available].sort((a, b) => b.value - a.value).slice(0, 5);

    return {
      available: available.length,
      coverage: COUNTRIES.length ? (available.length / COUNTRIES.length) * 100 : 0,
      ranked,
      max: ranked[0]?.value ?? 0,
    };
  }, [customData, historicalData, metric, year]);

  const definition = METRICS[metric];
  const metadata = historicalData?.indicators[metric];
  const periodSource = metadata?.sourcesByPeriod?.find(
    (period) => year >= period.start && year <= period.end,
  )?.source;

  return (
    <aside
      className="atlas-side-stats hidden lg:flex"
      aria-label={`${year} 年${definition.label}快照`}
    >
      <section className="atlas-data-block">
        <div className="atlas-panel-heading">
          <span>记录可用率</span>
          <span className="atlas-panel-code">{year}</span>
        </div>
        <div className="mt-5 grid grid-cols-[1fr_auto] items-end gap-4">
          <p className="font-mono text-4xl leading-none tabular-nums text-primary">
            {snapshot.coverage.toFixed(1)}%
          </p>
          <p className="pb-1 text-right text-[11px] leading-4 text-muted-foreground">
            {snapshot.available} / {COUNTRIES.length}
            <br />
            个地图实体
          </p>
        </div>
      </section>

      <section className="atlas-data-block flex-1">
        <div className="atlas-panel-heading">
          <span>最高记录值</span>
        </div>
        {snapshot.ranked.length ? (
          <ol className="mt-4 space-y-4">
            {snapshot.ranked.map(({ country, value }, index) => (
              <li key={country.iso3}>
                <div className="grid grid-cols-[1.25rem_1fr] items-start gap-2">
                  <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-xs text-foreground">
                      {countryNameZh(country)}
                    </span>
                    <span className="mt-1 block font-mono text-[10px] tabular-nums text-primary">
                      {formatRankValue(metric, value)}
                    </span>
                  </div>
                </div>
                <div className="mt-2 ml-[2.05rem]">
                  <div
                    className="h-px bg-primary/70 transition-[width] duration-500"
                    style={{
                      width: `${snapshot.max > 0 ? Math.max(7, (value / snapshot.max) * 100) : 0}%`,
                    }}
                    aria-hidden="true"
                  />
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
            该指标在这一年份暂无数据。
          </p>
        )}
      </section>

      <section className="atlas-data-block">
        <div className="atlas-panel-heading">
          <span>数据集说明</span>
        </div>
        <dl className="mt-4 space-y-3 text-[11px] leading-relaxed">
          <div>
            <dt className="text-muted-foreground">单位</dt>
            <dd className="mt-0.5 text-foreground">{definition.unit}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">来源</dt>
            <dd className="mt-0.5 text-foreground">
              {periodSource ?? metadata?.source ?? "经核实的历史数据源"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">记录状态</dt>
            <dd className="mt-0.5 text-foreground">历史估算值；缺失记录保持不可用</dd>
          </div>
        </dl>
      </section>
    </aside>
  );
}
