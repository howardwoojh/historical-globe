import { METRICS, type MetricId } from "@/data/metrics";
import { formatMetricValue, type ChoroplethScale } from "@/lib/choropleth";
import { cn } from "@/lib/utils";

export function Legend({
  compact = false,
  metric,
  scale,
  highlightClass,
  onHighlight,
}: {
  compact?: boolean;
  metric: MetricId;
  scale: ChoroplethScale;
  highlightClass: number | null;
  onHighlight: (index: number | null) => void;
}) {
  const def = METRICS[metric];

  return (
    <div
      className={cn(
        "pointer-events-auto rounded-xl border border-primary/15 bg-card/88 text-card-foreground shadow-[0_12px_36px_rgb(0_0_0_/_.32)] backdrop-blur-md",
        compact ? "w-48 p-2.5" : "w-[min(100%,20rem)] p-3 md:p-4",
      )}
    >
      <p className="text-xs font-medium text-muted-foreground">{def.label}</p>
      <div className="mt-3 flex overflow-hidden rounded-sm">
        {scale.breaks.map((brk, i) => (
          <button
            key={i}
            type="button"
            aria-label={`${formatMetricValue(metric, brk.min)}至${formatMetricValue(metric, brk.max)}`}
            aria-pressed={highlightClass === i}
            className={cn(
              "h-3 flex-1 transition-opacity duration-150",
              highlightClass != null && highlightClass !== i && "opacity-35",
            )}
            style={{ background: brk.color }}
            onMouseEnter={() => onHighlight(i)}
            onMouseLeave={() => onHighlight(null)}
            onFocus={() => onHighlight(i)}
            onBlur={() => onHighlight(null)}
            onClick={() => onHighlight(highlightClass === i ? null : i)}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] tabular-nums text-muted-foreground">
        <span>{formatMetricValue(metric, scale.min)}</span>
        <span>{formatMetricValue(metric, scale.max)}</span>
      </div>
      {!compact ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-block size-2.5 rounded-xs bg-choro-empty" />
          无数据
        </div>
      ) : null}
    </div>
  );
}
