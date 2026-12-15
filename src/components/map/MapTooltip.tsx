import { forwardRef } from "react";
import { METRICS, type MetricId } from "@/data/metrics";
import { formatMetricValue } from "@/lib/choropleth";
import type { HoverInfo } from "./WorldMap";
import type { HistoricalDataset, ImportedHistoricalData } from "@/data/historical";

import { metricValue as getMetricValue } from "@/data/countries";

export const MapTooltip = forwardRef<HTMLDivElement, {
  hover: HoverInfo | null;
  metric: MetricId;
  year: number;
  historicalData: HistoricalDataset | null;
  customData: ImportedHistoricalData | null;
}>(
  function MapTooltip({ hover, metric, year, historicalData, customData }, ref) {
    if (!hover) return null;

    const def = METRICS[metric];
    const value = hover.country ? getMetricValue(hover.country, metric, year, historicalData, customData) : null;

    return (
      <div
        ref={ref}
        className="pointer-events-none fixed z-40 w-[220px] rounded-md border border-border bg-popover px-3 py-2.5 text-popover-foreground shadow-[0_12px_40px_rgb(0_0_0_/_.45)]"
        role="status"
      >
        <p className="font-display text-base leading-snug tracking-tight">{hover.name}</p>
        <p className="mt-1 text-xs text-muted-foreground">{def.short}</p>
        <p className="mt-0.5 font-mono text-sm tabular-nums">{formatMetricValue(metric, value)}</p>
      </div>
    );
  },
);
