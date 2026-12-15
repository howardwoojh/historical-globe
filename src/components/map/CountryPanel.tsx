import { X, GitCompare } from "lucide-react";
import { useMemo } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { REGION_LABEL, metricPoint, metricValue, type CountryRecord } from "@/data/countries";
import { countryNameZh, statusLabelZh } from "@/data/localization";
import { METRIC_LIST, METRICS, type MetricId } from "@/data/metrics";
import { formatMetricValue } from "@/lib/choropleth";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { CountryInfo } from "@/data/useAtlasData";
import type { HistoricalDataset, ImportedHistoricalData } from "@/data/historical";

function TrendChart({
  country,
  compare,
  metric,
  historicalData,
  customData,
}: {
  country: CountryRecord;
  compare: CountryRecord | null;
  metric: MetricId;
  historicalData: HistoricalDataset | null;
  customData: ImportedHistoricalData | null;
}) {
  const data = useMemo(() => {
    if (!historicalData) return [];
    const years = Array.from({ length: 105 }, (_, index) => 1900 + index);
    return years.map((year) => ({
      year: String(year),
      country: metricValue(country, metric, year, historicalData, customData),
      compare: compare ? metricValue(compare, metric, year, historicalData, customData) : null,
    }));
  }, [country, compare, metric, historicalData, customData]);

  const hasData = data.some((point) => point.country != null || point.compare != null);
  if (!hasData) {
    return <div className="p-4 text-center text-sm text-muted-foreground">暂无历史数据</div>;
  }

  return (
    <div className="h-48 w-full mt-4">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <XAxis
            dataKey="year"
            tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }}
            tickMargin={8}
            minTickGap={20}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={(val) => formatMetricValue(metric, val).replace(/[^0-9.万亿-]/g, "")}
            tick={{ fontSize: 10, fill: "var(--color-muted-foreground)" }}
            width={40}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--color-popover)",
              borderColor: "var(--color-border)",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(value: number) => formatMetricValue(metric, value)}
            labelStyle={{ color: "var(--color-muted-foreground)", marginBottom: "4px" }}
            itemStyle={{ color: "var(--color-foreground)" }}
          />
          <Line
            type="monotone"
            dataKey="country"
            connectNulls={false}
            stroke="var(--color-primary)"
            strokeWidth={2}
            dot={false}
            name={countryNameZh(country)}
          />
          {compare && (
            <Line
              type="monotone"
              dataKey="compare"
              connectNulls={false}
              stroke="var(--color-destructive)"
              strokeWidth={2}
              dot={false}
              name={countryNameZh(compare)}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function Overview({
  metric,
  year,
}: {
  metric: MetricId;
  year: number;
}) {
  const def = METRICS[metric];
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-6 pb-4">
        <p className="text-xs font-medium text-muted-foreground">世界快照 · {year} 年</p>
        <h2 className="mt-2 font-display text-2xl leading-tight tracking-tight">{def.label}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{def.description}</p>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          单位：{def.unit}。现有数值标记为估算值；缺失记录保持为不可用。
        </p>
      </div>
      <Separator />
      <div className="flex-1 p-5 text-center text-muted-foreground text-sm">
        选择一个国家或地区以查看详情。
      </div>
    </div>
  );
}

export function CountryPanel({
  country,
  compare,
  metric,
  year,
  historicalData,
  customData,
  countryInfo,
  isCompareMode,
  onClose,
  onSelectMetric,
  onToggleCompare,
}: {
  country: CountryRecord | null;
  compare: CountryRecord | null;
  metric: MetricId;
  year: number;
  historicalData: HistoricalDataset | null;
  customData: ImportedHistoricalData | null;
  countryInfo: CountryInfo | null;
  isCompareMode?: boolean;
  onClose: () => void;
  onSelectMetric: (id: MetricId) => void;
  onToggleCompare: () => void;
}) {
  if (!country) {
    return <Overview metric={metric} year={year} />;
  }

  const info = countryInfo?.[country.iso3];
  const compareInfo = compare ? countryInfo?.[compare.iso3] : null;
  const countryName = countryNameZh(country);
  const compareName = compare ? countryNameZh(compare) : null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-start justify-between px-5 pt-5">
        <div className="min-w-0 flex-1 pr-4">
          <div className="flex items-center gap-3">
            {info?.flag && (
              <img
                src={info.flag}
                alt={`${countryName}国旗`}
                className="w-8 h-6 rounded-sm object-cover border border-border shadow-sm"
              />
            )}
            <h2 className="font-display text-2xl leading-tight tracking-tight truncate">
              {countryName}
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {REGION_LABEL[country.region]} · ISO3 {country.iso3}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={isCompareMode ? "取消比较" : "比较国家"}
            onClick={onToggleCompare}
            className={
              isCompareMode ? "bg-destructive text-destructive-foreground border-destructive" : ""
            }
          >
            <GitCompare className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="关闭国家详情" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <ScrollArea className="flex-1 mt-4">
        {isCompareMode && !compare && (
          <div className="px-5 mb-4">
            <div className="flex items-center gap-3 rounded-md border border-destructive/20 bg-destructive/10 p-3">
              <p className="text-sm font-medium text-destructive">
                请在地图上再选择一个国家进行比较…
              </p>
            </div>
          </div>
        )}
        {compare && (
          <div className="px-5 mb-4">
            <div className="flex items-center gap-3 rounded-md border border-destructive/20 bg-destructive/10 p-3">
              {compareInfo?.flag && (
                <img
                  src={compareInfo.flag}
                  alt={`${compareName}国旗`}
                  className="w-6 h-4 rounded-sm object-cover border border-border shadow-sm"
                />
              )}
              <div>
                <p className="text-xs font-semibold text-destructive">对比对象</p>
                <p className="text-sm font-medium">{compareName}</p>
              </div>
            </div>
          </div>
        )}

        <div className="px-5 pb-6">
          <h3 className="mb-2 text-lg font-semibold">历史趋势 · 1900-2004</h3>
          <TrendChart
            country={country}
            compare={compare}
            metric={metric}
            historicalData={historicalData}
            customData={customData}
          />
        </div>

        <Separator />

        <div className="p-2">
          {METRIC_LIST.map((mDef) => {
            const m = mDef.id;
            const point1 = metricPoint(country, m, year, historicalData, customData);
            const point2 = compare
              ? metricPoint(compare, m, year, historicalData, customData)
              : null;
            return (
              <button
                key={m}
                type="button"
                onClick={() => onSelectMetric(m)}
                className={cn(
                  "flex w-full flex-col gap-2 rounded-md p-3 text-left transition-colors duration-150 hover:bg-accent",
                  metric === m && "bg-accent",
                )}
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">{METRICS[m].label}</span>
                  <div className="text-right">
                    <span className="font-mono text-sm tabular-nums">
                      {formatMetricValue(m, point1.value)}
                    </span>
                    {compare && (
                      <span className="font-mono text-sm tabular-nums text-destructive ml-2">
                        对比 {formatMetricValue(m, point2?.value)}
                      </span>
                    )}
                  </div>
                </div>
                {metric === m ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {point1.source} · {statusLabelZh(point1.status)}
                  </p>
                ) : null}
              </button>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
