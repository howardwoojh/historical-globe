import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Globe2, Upload } from "lucide-react";
import Papa from "papaparse";
import { COUNTRIES, COUNTRY_BY_ID, metricValue, type CountryRecord } from "@/data/countries";
import { METRICS, type MetricId } from "@/data/metrics";
import type { ImportedHistoricalData } from "@/data/historical";
import { parseHistoricalRows } from "@/data/csvImport";
import { buildScale } from "@/lib/choropleth";
import { withBasePath } from "@/lib/basePath";
import { CountryPanel } from "./CountryPanel";
import { CountrySearch } from "./CountrySearch";
import { Legend } from "./Legend";
import { MetricSwitcher } from "./MetricSwitcher";
import { WorldMap, type MapHandle } from "./WorldMap";
import { ZoomControls } from "./ZoomControls";
import { Timeline } from "./Timeline";
import { AtlasSideStats } from "./AtlasSideStats";
import { useAtlasData } from "@/data/useAtlasData";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/lib/useMediaQuery";

type AtlasAppProps = {
  focusMode?: boolean;
  metric?: MetricId;
  onMetricChange?: (metric: MetricId) => void;
};

export function AtlasApp({
  focusMode = false,
  metric: controlledMetric,
  onMetricChange,
}: AtlasAppProps = {}) {
  const [localMetric, setLocalMetric] = useState<MetricId>("population");
  const metric = controlledMetric ?? localMetric;
  const setMetric = useCallback(
    (nextMetric: MetricId) => {
      if (controlledMetric == null) setLocalMetric(nextMetric);
      onMetricChange?.(nextMetric);
    },
    [controlledMetric, onMetricChange],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [highlightClass, setHighlightClass] = useState<number | null>(null);

  const [year, setYear] = useState(2004);
  const [isPlaying, setIsPlaying] = useState(false);
  const [customData, setCustomData] = useState<ImportedHistoricalData | null>(null);
  const [importNotice, setImportNotice] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  const mapRef = useRef<MapHandle>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { historicalData, countryInfo, dataError } = useAtlasData();
  const isWide = useMediaQuery("(min-width: 1024px)");

  const scale = useMemo(() => {
    const values = COUNTRIES.map((country) =>
      metricValue(country, metric, year, historicalData, customData),
    );
    return buildScale(metric, values);
  }, [metric, year, historicalData, customData]);

  const [isCompareMode, setIsCompareMode] = useState(false);
  const selected = selectedId ? (COUNTRY_BY_ID.get(selectedId) ?? null) : null;
  const compare = compareId ? (COUNTRY_BY_ID.get(compareId) ?? null) : null;

  const selectCountry = useCallback(
    (country: CountryRecord | null) => {
      if (isCompareMode && country && country.id !== selectedId) {
        setCompareId(country.id);
      } else {
        setSelectedId(country?.id ?? null);
        if (!country) {
          setCompareId(null);
          setIsCompareMode(false);
        }
      }
    },
    [isCompareMode, selectedId],
  );

  const toggleCompare = useCallback(() => {
    if (isCompareMode) {
      setIsCompareMode(false);
      setCompareId(null);
    } else {
      setIsCompareMode(true);
      setCompareId(null);
    }
  }, [isCompareMode]);

  const pickCountry = useCallback(
    (country: CountryRecord) => {
      if (isCompareMode) {
        if (country.id !== selectedId) setCompareId(country.id);
      } else {
        setSelectedId(country.id);
        setCompareId(null);
        requestAnimationFrame(() => mapRef.current?.zoomTo(country.id));
      }
    },
    [isCompareMode, selectedId],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedId(null);
        setCompareId(null);
        setIsCompareMode(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleExportPNG = async () => {
    try {
      const svg = containerRef.current?.querySelector("svg.map-canvas");
      if (!svg) return;

      const clone = svg.cloneNode(true) as SVGSVGElement;
      const style = document.createElement("style");
      style.textContent = `
        :root {
          --color-ocean: #061018;
          --color-choro-1: #243a4b;
          --color-choro-2: #315869;
          --color-choro-3: #3f7480;
          --color-choro-4: #5a8e8b;
          --color-choro-5: #7eaa94;
          --color-choro-6: #adc39d;
          --color-choro-7: #ded5ad;
          --color-choro-empty: #17242d;
          --color-map-stroke: rgb(6 16 24 / 62%);
          --color-map-highlight: #efb84a;
        }
        .country-path { stroke: rgb(6 16 24 / 46%); stroke-width: 0.45px; vector-effect: non-scaling-stroke; }
        .country-path.is-dim { fill-opacity: 0.38; }
        .graticule-path { fill: none; stroke: rgb(224 234 236 / 7%); stroke-width: 0.5px; vector-effect: non-scaling-stroke; }
        .sphere-path { fill: var(--color-ocean); stroke: rgb(224 234 236 / 12%); stroke-width: 1px; vector-effect: non-scaling-stroke; }
      `;
      clone.prepend(style);

      const data = new XMLSerializer().serializeToString(clone);
      const blob = new Blob([data], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `meridian-map-${metric}-${year}.svg`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
    }
  };

  const handleUploadCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const input = e.currentTarget;
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      complete: (results) => {
        input.value = "";
        if (results.errors.length) {
          const first = results.errors[0];
          setImportNotice({
            kind: "error",
            message: `CSV 解析错误${first?.row != null ? `（第 ${first.row + 1} 行）` : ""}：${first?.message ?? "未知错误"}`,
          });
          return;
        }
        const parsed = parseHistoricalRows(results.data, {
          defaultIndicator: metric,
          validIso3: new Set(COUNTRIES.map((country) => country.iso3)),
          fields: results.meta.fields,
        });
        if (!parsed.data) {
          const first = parsed.errors[0];
          setImportNotice({
            kind: "error",
            message: first
              ? `第 ${first.row} 行，字段 ${first.field}：${first.message}`
              : "CSV 无法导入。",
          });
          return;
        }
        setCustomData(parsed.data);
        const warning = parsed.warnings[0] ? ` ${parsed.warnings[0]}` : "";
        setImportNotice({
          kind: "success",
          message: `已导入 ${parsed.recordCount.toLocaleString("zh-CN")} 条历史记录。${warning}`,
        });
      },
    });
  };

  return (
    <div
      className={`atlas-shell ${focusMode ? "atlas-shell-focus min-h-[100dvh]" : "h-auto min-h-[50rem] border-y border-border md:h-[min(59rem,calc(100dvh-4rem))] md:min-h-[48rem] md:rounded-[2rem] md:border"} ${selected ? "has-country" : ""} relative flex flex-col overflow-hidden bg-background text-foreground`}
    >
      {focusMode ? (
        <nav
          aria-label="地图工具"
          className="atlas-focus-tools absolute top-3 right-3 left-3 z-20 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border border-border bg-background/82 p-2 backdrop-blur-xl md:top-5 md:right-auto md:left-5 md:w-[min(43rem,calc(100%-2.5rem))] md:grid-cols-[minmax(12rem,1fr)_auto_auto]"
        >
          <CountrySearch onPick={pickCountry} />
          <div className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
            <MetricSwitcher value={metric} onChange={setMetric} />
          </div>
          <Button asChild variant="outline" className="row-start-1 md:row-start-auto">
            <a href={withBasePath("globe-prototype")} aria-label="打开 3D 地球">
              <Globe2 aria-hidden="true" />
              <span className="hidden sm:inline">3D 地球</span>
              <span className="sm:hidden">3D</span>
            </a>
          </Button>
        </nav>
      ) : (
        <header className="atlas-console-header relative z-20 shrink-0 px-3 py-3 md:px-4">
          <div className="atlas-console-nav flex min-w-0 flex-wrap items-center gap-3 xl:flex-nowrap">
            <div className="atlas-console-brand min-w-fit pr-2">
              <p className="text-sm font-semibold leading-none tracking-[-0.02em]">
                {focusMode ? "全球历史地球" : "百年变迁"}
              </p>
              <p className="mt-1 font-mono text-[9px] tracking-[0.08em] text-muted-foreground uppercase">
                经核实的历史记录 / 1900—2004
              </p>
            </div>

            <div className="atlas-metric-nav min-w-0 flex-1 xl:flex xl:justify-center">
              <MetricSwitcher value={metric} onChange={setMetric} />
            </div>

            <div className="atlas-console-actions flex min-w-0 flex-1 flex-wrap items-center gap-2 xl:flex-initial xl:flex-nowrap xl:justify-end">
              <div className="atlas-search-wrap min-w-0 flex-1 xl:w-56 xl:flex-none">
                <CountrySearch onPick={pickCountry} />
              </div>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="将当前地图导出为 SVG"
                onClick={handleExportPNG}
              >
                <Download aria-hidden="true" />
              </Button>

              <Button asChild variant="outline" size="icon-sm">
                <label>
                  <input
                    type="file"
                    accept=".csv"
                    aria-label="上传历史 CSV"
                    className="sr-only"
                    onChange={handleUploadCSV}
                  />
                  <Upload aria-hidden="true" />
                </label>
              </Button>

              {customData ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCustomData(null);
                    setImportNotice(null);
                  }}
                >
                  清除 CSV
                </Button>
              ) : null}
            </div>
          </div>

          {dataError ? (
            <p role="alert" className="mt-3 text-xs text-destructive">
              {dataError}
            </p>
          ) : null}
          {importNotice ? (
            <p
              role={importNotice.kind === "error" ? "alert" : "status"}
              className={`mt-3 text-xs ${importNotice.kind === "error" ? "text-destructive" : "text-muted-foreground"}`}
            >
              {importNotice.message}
            </p>
          ) : null}
        </header>
      )}

      <div className="atlas-console-grid relative grid min-h-0 flex-1 grid-cols-1 overflow-hidden">
        {!focusMode ? (
          <AtlasSideStats
            metric={metric}
            year={year}
            historicalData={historicalData}
            customData={customData}
          />
        ) : null}

        <div
          className={
            focusMode
              ? "atlas-map-stage relative z-0 min-h-[100dvh] min-w-0"
              : "atlas-map-stage relative z-0 h-[42rem] min-h-[42rem] min-w-0 md:h-auto md:min-h-0"
          }
          ref={containerRef}
        >
          {!focusMode ? (
            <div className="atlas-stage-label pointer-events-none absolute top-4 left-4 z-10 border border-border bg-card/82 px-3 py-2 backdrop-blur-md md:top-5 md:left-5">
              <p className="text-xs text-muted-foreground">地球视图</p>
              <p className="mt-1 font-mono text-xs text-foreground">
                {METRICS[metric].label} / {year}
              </p>
            </div>
          ) : null}

          <WorldMap
            ref={mapRef}
            metric={metric}
            scale={scale}
            selectedId={selectedId}
            compareId={compareId}
            highlightClass={highlightClass}
            onSelect={selectCountry}
            isGlobe
            year={year}
            historicalData={historicalData}
            customData={customData}
            showTooltip={!focusMode || Boolean(selected)}
          />

          {!focusMode ? (
            <div className="atlas-zoom-control pointer-events-none absolute top-3 right-3 z-10 md:top-5 md:right-5">
              <ZoomControls
                onZoomIn={() => mapRef.current?.zoomIn()}
                onZoomOut={() => mapRef.current?.zoomOut()}
                onReset={() => mapRef.current?.reset()}
              />
            </div>
          ) : null}

          {!focusMode || selected ? (
            <div className="atlas-map-bottom pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-3 p-3 md:p-5">
              <div className="flex items-end justify-between">
                <div className="sm:hidden">
                  <Legend
                    compact
                    metric={metric}
                    scale={scale}
                    highlightClass={highlightClass}
                    onHighlight={setHighlightClass}
                  />
                </div>
                <div className="hidden sm:block">
                  <Legend
                    metric={metric}
                    scale={scale}
                    highlightClass={highlightClass}
                    onHighlight={setHighlightClass}
                  />
                </div>
                <p className="atlas-map-hint hidden max-w-56 rounded-lg border border-border bg-card/78 px-3 py-2 text-right text-[11px] leading-4 text-muted-foreground backdrop-blur-md md:block">
                  拖动以旋转地球。选择国家查看详情；缺失数据以深色表示。
                </p>
              </div>
              <div className="pointer-events-auto mx-auto w-full max-w-2xl">
                <Timeline
                  year={year}
                  minYear={1900}
                  maxYear={2004}
                  isPlaying={isPlaying}
                  onYearChange={setYear}
                  onTogglePlay={() => setIsPlaying(!isPlaying)}
                />
              </div>
            </div>
          ) : null}
        </div>

        {isWide && (!focusMode || selected) ? (
          <aside className="atlas-country-panel atlas-floating-side z-10 flex min-h-0 flex-col overflow-y-auto border border-border bg-card/88 backdrop-blur-xl">
            <CountryPanel
              country={selected}
              compare={compare}
              metric={metric}
              year={year}
              historicalData={historicalData}
              customData={customData}
              countryInfo={countryInfo}
              isCompareMode={isCompareMode}
              onClose={() => setSelectedId(null)}
              onSelectMetric={setMetric}
              onToggleCompare={toggleCompare}
            />
          </aside>
        ) : null}
      </div>

      {selected && !isWide ? (
        <div
          className={
            focusMode
              ? "absolute inset-x-3 bottom-3 z-20 h-[min(34rem,70dvh)] overflow-hidden rounded-2xl border border-border bg-card/94 shadow-2xl backdrop-blur-xl"
              : "h-[34rem] overflow-hidden border-t border-border bg-card"
          }
        >
          <CountryPanel
            country={selected}
            compare={compare}
            metric={metric}
            year={year}
            historicalData={historicalData}
            customData={customData}
            countryInfo={countryInfo}
            isCompareMode={isCompareMode}
            onClose={() => setSelectedId(null)}
            onSelectMetric={setMetric}
            onToggleCompare={toggleCompare}
          />
        </div>
      ) : null}
    </div>
  );
}
