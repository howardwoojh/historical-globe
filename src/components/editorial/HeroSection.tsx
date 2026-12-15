import { AtlasApp } from "@/components/map/AtlasApp";
import type { MetricId } from "@/data/metrics";

export function HeroSection({
  metric,
  onMetricChange,
}: {
  metric: MetricId;
  onMetricChange: (metric: MetricId) => void;
}) {
  return (
    <section
      id="top"
      aria-label="全球历史地图"
      className="hero-observatory relative isolate min-h-[100dvh] overflow-hidden"
    >
      <div id="explore" className="min-h-[100dvh]">
        <AtlasApp focusMode metric={metric} onMetricChange={onMetricChange} />
      </div>
    </section>
  );
}
