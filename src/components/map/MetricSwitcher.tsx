import { METRIC_LIST, type MetricId } from "@/data/metrics";
import { cn } from "@/lib/utils";

export function MetricSwitcher({
  value,
  onChange,
}: {
  value: MetricId;
  onChange: (id: MetricId) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="地图指标"
      className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-secondary/60 p-1"
    >
      {METRIC_LIST.map((metric) => {
        const active = metric.id === value;
        return (
          <button
            key={metric.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={cn(
              "h-9 shrink-0 rounded-full border px-3 text-sm font-medium transition-[background-color,color,border-color] duration-150",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground",
            )}
            onClick={() => onChange(metric.id)}
          >
            {metric.short}
          </button>
        );
      })}
    </div>
  );
}
