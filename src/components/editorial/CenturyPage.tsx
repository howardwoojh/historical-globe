import { useState } from "react";
import type { MetricId } from "@/data/metrics";
import { HeroSection } from "./HeroSection";

export function CenturyPage() {
  const [explorerMetric, setExplorerMetric] = useState<MetricId>("population");

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only z-[100] bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        跳至主要内容
      </a>
      <main id="main-content" className="min-h-[100dvh]">
        <HeroSection metric={explorerMetric} onMetricChange={setExplorerMetric} />
      </main>
    </div>
  );
}
