import { useMemo } from "react";
import { WorldMap } from "@/components/map/WorldMap";
import { COUNTRIES, metricValue } from "@/data/countries";
import { useAtlasData } from "@/data/useAtlasData";
import { buildScale } from "@/lib/choropleth";

const HERO_YEAR = 2004;

export function HeroMapPreview() {
  const { historicalData } = useAtlasData();
  const scale = useMemo(
    () =>
      buildScale(
        "population",
        COUNTRIES.map((country) =>
          metricValue(country, "population", HERO_YEAR, historicalData, null),
        ),
      ),
    [historicalData],
  );

  return (
    <div className="hero-globe relative isolate h-full min-h-[30rem] overflow-hidden lg:min-h-[42rem]">
      <div className="pointer-events-none absolute inset-0 opacity-95" aria-hidden="true">
        <WorldMap
          metric="population"
          scale={scale}
          selectedId={null}
          compareId={null}
          highlightClass={null}
          onSelect={() => undefined}
          isGlobe={false}
          year={HERO_YEAR}
          historicalData={historicalData}
          customData={null}
        />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(9_12_9_/_0.42)_0%,transparent_42%,rgb(9_12_9_/_0.16)_100%)]" />
      <div className="absolute top-5 right-5 hidden rounded-xl border border-border bg-card/82 px-3 py-2 text-right shadow-[0_12px_34px_rgb(0_0_0_/_0.28)] backdrop-blur-md lg:block">
        <p className="text-xs text-muted-foreground">人口地图</p>
        <p className="mt-1 font-mono text-xs tabular-nums text-foreground">2004 / 人</p>
      </div>
    </div>
  );
}
