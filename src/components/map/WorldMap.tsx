import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  geoEqualEarth,
  geoOrthographic,
  geoGraticule10,
  geoPath,
  geoCentroid,
  type GeoPermissibleObjects,
  type GeoProjection,
} from "d3-geo";
import { select } from "d3-selection";
import { drag } from "d3-drag";
import { interpolate } from "d3-interpolate";
import "d3-transition";
import { zoom as d3Zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from "d3-zoom";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { HIDDEN_NE_NAMES, lookupCountry, metricValue, type CountryRecord } from "@/data/countries";
import { countryNameZh } from "@/data/localization";
import type { HistoricalDataset, ImportedHistoricalData } from "@/data/historical";
import type { MetricId } from "@/data/metrics";
import type { ChoroplethScale } from "@/lib/choropleth";
import { withBasePath } from "@/lib/basePath";
import { cn } from "@/lib/utils";
import { MapTooltip } from "./MapTooltip";

const WIDTH = 980;
const HEIGHT = 520;
const SCALE_EXTENT: [number, number] = [1, 14];
const SPHERE: GeoPermissibleObjects = { type: "Sphere" };

type CountryFeature = Feature<Geometry, { name: string }> & { id?: string | number };

type Prepared = {
  key: string;
  name: string;
  d: string;
  country?: CountryRecord;
  feature: CountryFeature;
};

export type MapHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  zoomTo: (countryId: string) => void;
};

export type HoverInfo = {
  country: CountryRecord | undefined;
  name: string;
  x: number;
  y: number;
};

type WorldMapProps = {
  metric: MetricId;
  scale: ChoroplethScale;
  selectedId: string | null;
  compareId?: string | null;
  highlightClass: number | null;
  onSelect: (country: CountryRecord | null) => void;
  isGlobe?: boolean;
  year: number;
  historicalData: HistoricalDataset | null;
  customData: ImportedHistoricalData | null;
  showTooltip?: boolean;
};

function padId(id: string | number | undefined): string {
  if (id == null || id === "") return "";
  return String(id).padStart(3, "0");
}

export const WorldMap = forwardRef<MapHandle, WorldMapProps>(function WorldMap(
  {
    metric,
    scale,
    selectedId,
    compareId,
    highlightClass,
    onSelect,
    isGlobe,
    year,
    historicalData,
    customData,
    showTooltip = true,
  },
  ref,
) {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const transformRef = useRef<ZoomTransform>(zoomIdentity);
  const preparedRef = useRef<Prepared[]>([]);
  const hoverKeyRef = useRef<string | null>(null);
  const ignoreClickRef = useRef(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [prepared, setPrepared] = useState<Prepared[]>([]);
  const [panning, setPanning] = useState(false);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const clipId = useId();

  // Globe rotation state (Default centered on India)
  const rotationRef = useRef<[number, number, number]>([-78.96, -20.59, 0]);
  const [tick, setTick] = useState(0); // force re-render on drag

  const projection = useMemo(() => {
    let proj: GeoProjection;
    if (isGlobe) {
      proj = geoOrthographic().fitExtent(
        [
          [16, 18],
          [WIDTH - 16, HEIGHT - 10],
        ],
        SPHERE,
      );
      proj.rotate(rotationRef.current);
    } else {
      proj = geoEqualEarth().fitExtent(
        [
          [16, 18],
          [WIDTH - 16, HEIGHT - 10],
        ],
        SPHERE,
      );
    }
    return proj;
    // `tick` deliberately invalidates this memo after rotationRef changes during drag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGlobe, tick]);

  const pathGen = useMemo(() => geoPath(projection), [projection]);
  const graticuleD = useMemo(() => pathGen(geoGraticule10()) ?? "", [pathGen]);
  const sphereD = useMemo(() => pathGen(SPHERE) ?? "", [pathGen]);

  // Load geojson once
  const featuresRef = useRef<CountryFeature[]>([]);
  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    fetch(withBasePath("geo/countries-50m.json"))
      .then((res) => {
        if (!res.ok) throw new Error("地图数据加载失败");
        return res.json() as Promise<Topology<{ countries: GeometryCollection }>>;
      })
      .then((topology) => {
        if (cancelled) return;
        const fc = feature(topology, topology.objects.countries) as FeatureCollection<
          Geometry,
          { name: string }
        >;
        featuresRef.current = fc.features as CountryFeature[];
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Update paths when projection or data loads
  useEffect(() => {
    if (status !== "ready") return;
    const next: Prepared[] = [];
    for (const f of featuresRef.current) {
      const name = f.properties?.name ?? "未知地区";
      if (HIDDEN_NE_NAMES.has(name)) continue;
      const d = pathGen(f);
      if (!d) continue; // backside of globe
      const country = lookupCountry(f.id, name);
      const key = country?.id ?? padId(f.id) ?? name;
      next.push({ key, name: country ? countryNameZh(country) : name, d, country, feature: f });
    }
    preparedRef.current = next;
    setPrepared(next);
  }, [pathGen, status]);

  useEffect(() => {
    const svg = svgRef.current;
    const g = gRef.current;
    if (!svg || !g || status !== "ready") return;

    const selection = select(svg);
    const globeG = select(g);

    // Always enable zoom on SVG
    const zoom = d3Zoom<SVGSVGElement, unknown>()
      .scaleExtent(SCALE_EXTENT)
      .extent([
        [0, 0],
        [WIDTH, HEIGHT],
      ])
      .translateExtent([
        [-WIDTH * 0.15, -HEIGHT * 0.15],
        [WIDTH * 1.15, HEIGHT * 1.15],
      ])
      .filter((event) => {
        if (event.type === "dblclick") return false;
        if (event.ctrlKey) return false;
        return true;
      })
      .on("start", (event) => {
        if (event.sourceEvent) {
          ignoreClickRef.current = false;
          setPanning(true);
        }
      })
      .on("zoom", (event) => {
        transformRef.current = event.transform;
        g.setAttribute("transform", event.transform.toString());
        if (event.sourceEvent) ignoreClickRef.current = true;
      })
      .on("end", () => setPanning(false));

    selection.call(zoom);
    zoomRef.current = zoom;

    if (isGlobe) {
      const dragBehavior = drag<SVGGElement, unknown>()
        .on("start", () => {
          setPanning(true);
          ignoreClickRef.current = false;
        })
        .on("drag", (event: any) => {
          ignoreClickRef.current = true;
          const rotate = rotationRef.current;
          // Scale rotation speed down when zoomed in so it feels 1:1 with mouse movement
          const k = 75 / 250 / transformRef.current.k;
          rotationRef.current = [rotate[0] + event.dx * k, rotate[1] - event.dy * k, rotate[2]];
          setTick((t) => t + 1);
        })
        .on("end", () => {
          setPanning(false);
        });

      globeG.call(dragBehavior);
    } else {
      globeG.on(".drag", null);
    }

    return () => {
      selection.on(".zoom", null);
      globeG.on(".drag", null);
      zoomRef.current = null;
    };
  }, [status, isGlobe]);

  const applyTransform = useCallback((next: ZoomTransform, duration = 0) => {
    const svg = svgRef.current;
    const zoom = zoomRef.current;
    if (!svg || !zoom) return;
    const sel = select(svg);
    if (duration > 0) {
      sel.transition().duration(duration).call(zoom.transform, next);
    } else {
      sel.call(zoom.transform, next);
    }
  }, []);

  const zoomToFeature = useCallback(
    (feat: CountryFeature, duration = 750) => {
      let b = pathGen.bounds(feat);
      let targetRot: [number, number, number] | null = null;

      if (isGlobe) {
        const centroid = geoCentroid(feat);
        let lon = -centroid[0];
        const lat = -centroid[1];
        const startRot = rotationRef.current;
        // Normalize lon to rotate the shortest path
        while (lon - startRot[0] > 180) lon -= 360;
        while (lon - startRot[0] < -180) lon += 360;
        targetRot = [lon, lat, 0];

        // We calculate bounds for scaling at the TARGET rotation
        const tempProj = geoOrthographic()
          .fitExtent(
            [
              [16, 18],
              [WIDTH - 16, HEIGHT - 10],
            ],
            SPHERE,
          )
          .rotate(targetRot);
        b = geoPath(tempProj).bounds(feat);
      }

      const [[x0, y0], [x1, y1]] = b;
      let k = 2.5;
      let tx = WIDTH / 2;
      let ty = HEIGHT / 2;

      if (!Number.isNaN(x0) && x0 !== Infinity && x0 !== -Infinity) {
        const dx = Math.max(x1 - x0, 8);
        const dy = Math.max(y1 - y0, 8);
        k = Math.max(1.2, Math.min(5.2, 0.42 / Math.max(dx / WIDTH, dy / HEIGHT)));
        tx = WIDTH / 2 - (k * (x0 + x1)) / 2;
        ty = HEIGHT / 2 - (k * (y0 + y1)) / 2;
      }

      if (isGlobe && targetRot) {
        const startRot = rotationRef.current;
        const rotInterp = interpolate(startRot, targetRot);

        // Start and target zoom transforms
        const startK = transformRef.current.k;
        const startTx = transformRef.current.x;
        const startTy = transformRef.current.y;
        const endTx = (WIDTH / 2) * (1 - k);
        const endTy = (HEIGHT / 2) * (1 - k);

        const startTime = performance.now();

        const animate = (time: number) => {
          const elapsed = time - startTime;
          let t = Math.min(1, elapsed / duration);
          // D3's default easeCubicInOut for silky smooth feel
          t = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

          // Interpolate rotation
          rotationRef.current = rotInterp(t) as [number, number, number];

          // Interpolate zoom transform manually
          const curK = startK + (k - startK) * t;
          const curTx = startTx + (endTx - startTx) * t;
          const curTy = startTy + (endTy - startTy) * t;
          const newTransform = zoomIdentity.translate(curTx, curTy).scale(curK);
          transformRef.current = newTransform;

          // Apply both in one frame
          const g = gRef.current;
          if (g) g.setAttribute("transform", newTransform.toString());
          setTick((tick) => tick + 1);

          if (elapsed < duration) {
            requestAnimationFrame(animate);
          } else {
            // Sync D3 zoom state at the end
            const svg = svgRef.current;
            const zoom = zoomRef.current;
            if (svg && zoom) {
              select(svg).call(zoom.transform, newTransform);
            }
          }
        };
        requestAnimationFrame(animate);
      } else {
        applyTransform(zoomIdentity.translate(tx, ty).scale(k), duration);
      }
    },
    [applyTransform, pathGen, isGlobe],
  );

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => {
        const svg = svgRef.current;
        const zoom = zoomRef.current;
        if (!svg || !zoom) return;
        select(svg).transition().duration(250).call(zoom.scaleBy, 1.4);
      },
      zoomOut: () => {
        const svg = svgRef.current;
        const zoom = zoomRef.current;
        if (!svg || !zoom) return;
        select(svg)
          .transition()
          .duration(250)
          .call(zoom.scaleBy, 1 / 1.4);
      },
      reset: () => {
        if (isGlobe) {
          rotationRef.current = [-78.96, -20.59, 0];
          setTick((t) => t + 1);
        }
        applyTransform(zoomIdentity, 500);
      },
      zoomTo: (countryId: string) => {
        const item = preparedRef.current.find((p) => p.country?.id === countryId);
        if (item) zoomToFeature(item.feature);
      },
    }),
    [applyTransform, zoomToFeature, isGlobe],
  );

  const setHoverClass = useCallback((key: string | null) => {
    const g = gRef.current;
    if (!g) return;
    if (hoverKeyRef.current && hoverKeyRef.current !== key) {
      g.querySelector(`[data-key="${CSS.escape(hoverKeyRef.current)}"]`)?.classList.remove(
        "is-hover",
      );
    }
    if (key) {
      g.querySelector(`[data-key="${CSS.escape(key)}"]`)?.classList.add("is-hover");
    }
    hoverKeyRef.current = key;
  }, []);

  const placeTooltip = useCallback((x: number, y: number) => {
    const el = tooltipRef.current;
    if (!el) return;
    const pad = 16;
    const w = 220;
    const h = 88;
    let left = x + 14;
    let top = y + 16;
    if (left + w > window.innerWidth - pad) left = x - w - 12;
    if (top + h > window.innerHeight - pad) top = y - h - 12;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, []);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<SVGSVGElement>) => {
      if (!showTooltip) return;
      const target = event.target as Element | null;
      const path = target?.closest?.("path.country-path") as SVGPathElement | null;
      if (!path) {
        if (hoverKeyRef.current) {
          setHoverClass(null);
          setHover(null);
        }
        return;
      }
      const key = path.dataset.key ?? null;
      placeTooltip(event.clientX, event.clientY);
      if (key === hoverKeyRef.current) return;
      setHoverClass(key);
      const item = preparedRef.current.find((p) => p.key === key);
      setHover({
        country: item?.country,
        name: item?.name ?? path.dataset.name ?? "未知地区",
        x: event.clientX,
        y: event.clientY,
      });
    },
    [placeTooltip, setHoverClass, showTooltip],
  );

  const handlePointerLeave = useCallback(() => {
    setHoverClass(null);
    setHover(null);
  }, [setHoverClass]);

  useLayoutEffect(() => {
    if (hover) placeTooltip(hover.x, hover.y);
  }, [hover, placeTooltip]);

  const handleClick = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      if (ignoreClickRef.current) {
        ignoreClickRef.current = false;
        return;
      }
      const target = event.target as Element | null;
      const path = target?.closest?.("path.country-path") as SVGPathElement | null;
      if (!path) {
        onSelect(null);
        return;
      }
      const key = path.dataset.key;
      const item = preparedRef.current.find((p) => p.key === key);
      if (!item?.country) {
        onSelect(null);
        return;
      }
      onSelect(item.country);
      zoomToFeature(item.feature);
    },
    [onSelect, zoomToFeature],
  );

  return (
    <div
      className={cn(
        "world-map-stage relative h-full w-full overflow-hidden bg-transparent",
        isGlobe && "is-globe",
      )}
    >
      {status === "loading" ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center">
          <p className="text-sm text-muted-foreground">正在加载地图…</p>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center px-6 text-center">
          <p className="text-sm text-muted-foreground">地图无法加载，请刷新页面后重试。</p>
        </div>
      ) : null}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className={cn("map-canvas h-full w-full", panning && "is-panning")}
        role="img"
        aria-label="世界分级设色地图"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
        style={{ cursor: isGlobe ? (panning ? "grabbing" : "grab") : "default" }}
      >
        <defs>
          <clipPath id={clipId}>
            <path d={sphereD} />
          </clipPath>
        </defs>
        <g ref={gRef} transform={transformRef.current.toString()}>
          <path className="sphere-path" d={sphereD} />
          <g clipPath={`url(#${clipId})`}>
            <path className="graticule-path" d={graticuleD} />
            {prepared.map((item) => {
              const value = item.country
                ? metricValue(item.country, metric, year, historicalData, customData)
                : null;
              const classIdx = scale.classIndex(value);
              const dim = highlightClass != null && classIdx !== highlightClass;
              return (
                <path
                  key={item.key}
                  data-key={item.key}
                  data-name={item.name}
                  d={item.d}
                  className={cn(
                    "country-path",
                    selectedId && item.country?.id === selectedId && "is-selected",
                    compareId && item.country?.id === compareId && "is-compared",
                    dim && "is-dim",
                  )}
                  style={{ fill: scale.colorOf(value) }}
                />
              );
            })}
          </g>
        </g>
      </svg>
      {showTooltip ? (
        <MapTooltip
          ref={tooltipRef}
          hover={hover}
          metric={metric}
          year={year}
          historicalData={historicalData}
          customData={customData}
        />
      ) : null}
    </div>
  );
});
