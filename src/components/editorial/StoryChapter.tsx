import { ArrowUpRight } from "lucide-react";
import type { HistoricalDataset } from "@/data/historical";
import type { MetricId } from "@/data/metrics";
import type { StoryChapterConfig } from "@/data/story";
import { Button } from "@/components/ui/button";
import { StoryChart } from "./StoryChart";

export function StoryChapter({
  chapter,
  historicalData,
  dataError,
  onExplore,
}: {
  chapter: StoryChapterConfig;
  historicalData: HistoricalDataset | null;
  dataError?: string | null;
  onExplore: (metric: MetricId) => void;
}) {
  const heading = (
    <div className="max-w-3xl">
      <p className="text-sm font-medium text-primary">{chapter.title}</p>
      <h2
        id={`${chapter.id}-title`}
        className="mt-3 font-display text-4xl leading-tight tracking-tight md:text-6xl"
      >
        {chapter.question}
      </h2>
      <p className="mt-5 max-w-[58ch] text-base leading-relaxed text-muted-foreground">
        {chapter.introduction}
      </p>
    </div>
  );

  const notes = (
    <div className="rounded-2xl border border-border bg-card/64 p-5">
      <dl className="space-y-5 text-sm">
        <div>
          <dt className="text-muted-foreground">定义</dt>
          <dd className="mt-1 leading-relaxed">{chapter.definition}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">来源</dt>
          <dd className="mt-1 leading-relaxed">{chapter.source}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">覆盖率</dt>
          <dd className="mt-1 font-mono text-xs leading-relaxed">{chapter.coverage}</dd>
        </div>
      </dl>
      <Button variant="outline" className="mt-7" onClick={() => onExplore(chapter.metric)}>
        在地图中查看
        <ArrowUpRight aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <section
      id={chapter.id}
      aria-labelledby={`${chapter.id}-title`}
      className="scroll-mt-24 border-b border-border"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-24 md:px-8 md:py-32">
        {chapter.layout === "wide" ? (
          <>
            {heading}
            <div className="mt-14 rounded-2xl border border-border bg-card/46 p-5 md:p-8">
              <StoryChart chapter={chapter} historicalData={historicalData} dataError={dataError} />
            </div>
            <div className="mt-10 grid gap-8 md:grid-cols-[1.3fr_0.7fr]">
              <p className="max-w-[65ch] font-display text-2xl leading-snug tracking-tight">
                {chapter.limitation}
              </p>
              {notes}
            </div>
          </>
        ) : null}

        {chapter.layout === "split" ? (
          <div className="grid gap-14 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
            <div>
              {heading}
              <div className="mt-10">{notes}</div>
            </div>
            <div className="rounded-2xl border border-border bg-card/46 p-5 md:p-8 lg:mt-24">
              <StoryChart chapter={chapter} historicalData={historicalData} dataError={dataError} />
              <p className="mt-8 max-w-[64ch] font-display text-xl leading-snug tracking-tight">
                {chapter.limitation}
              </p>
            </div>
          </div>
        ) : null}

        {chapter.layout === "offset" ? (
          <>
            <div className="ml-auto max-w-4xl">{heading}</div>
            <div className="mt-14 grid gap-10 lg:grid-cols-[0.42fr_1.58fr] lg:items-start">
              <div>
                <p className="font-display text-2xl leading-snug tracking-tight">
                  {chapter.limitation}
                </p>
                <div className="mt-10">{notes}</div>
              </div>
              <div className="rounded-2xl border border-border bg-card/46 p-5 md:p-8">
                <StoryChart
                  chapter={chapter}
                  historicalData={historicalData}
                  dataError={dataError}
                />
              </div>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
