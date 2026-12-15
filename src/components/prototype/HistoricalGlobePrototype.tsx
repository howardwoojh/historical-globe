import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  CircleHelp,
  ExternalLink,
  Hand,
  MapPin,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Satellite,
  SlidersHorizontal,
  ZoomIn,
  X,
} from "lucide-react";
import { geoCentroid, geoDistance } from "d3-geo";
import { interpolateRgbBasis } from "d3-interpolate";
import { feature } from "topojson-client";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { GlobeMethods } from "react-globe.gl";
import { HIDDEN_NE_NAMES, lookupCountry, metricValue, type CountryRecord } from "@/data/countries";
import { countryNameZh } from "@/data/localization";
import { METRIC_LIST, METRICS, type MetricId } from "@/data/metrics";
import { useAtlasData } from "@/data/useAtlasData";
import { withBasePath } from "@/lib/basePath";
import { formatMetricValue } from "@/lib/choropleth";
import { cn } from "@/lib/utils";
import {
  HOME_GLOBE_VIEW,
  buildCameraFlight,
  buildSpatialWaveBands,
  type CameraFlightStep,
  type GlobeView,
} from "./globeMotion";
import {
  aggregateDashboardValues,
  buildTrendYears,
  normalizedSeries,
  percentChange,
} from "./globeDashboard";

const EARTH_TEXTURE = withBasePath("earth-blue-marble.jpg");
const WIKIPEDIA_SUMMARY_API = "https://en.wikipedia.org/api/rest_v1/page/summary/";
const KARTAVIEW_PHOTO_API = "https://api.kartaview.org/2.0/photo/";
const NASA_GIBS_TILE_API = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best";
const NASA_GIBS_LAYER = "MODIS_Terra_CorrectedReflectance_TrueColor";
const COUNTRY_MEDIA_CACHE_VERSION = "capital-v2";
const SATELLITE_ZOOM = 4;
const SATELLITE_TILE_SIZE = 256;
const DATA_COLOR_SCALE = interpolateRgbBasis(["#c9e7f7", "#78bce3", "#2f79b7", "#123f78"]);

function dataColor(ratio: number): string {
  return DATA_COLOR_SCALE(Math.max(0, Math.min(1, ratio)));
}

function dataColorAlpha(ratio: number, alpha: number): string {
  const color = dataColor(ratio);
  const values = color.match(/\d+(\.\d+)?/g);
  if (!values || values.length < 3) return color;
  const [red, green, blue] = values;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

type CountryGeometry = Polygon | MultiPolygon;
type CountryFeature = Feature<CountryGeometry, { name: string }> & { id?: string | number };

type GlobeShape = {
  country: CountryRecord;
  feature: CountryFeature;
  lat: number;
  lng: number;
};

type GlobePoint = GlobeShape & {
  iso3: string;
  name: string;
  value: number;
  ratio: number;
  altitude: number;
  radius: number;
};

type GlobeBuilding = GlobePoint & {
  buildingId: string;
};

type GlobeLabel = GlobePoint & {
  rank: number;
  label: string;
  labelAltitude: number;
};

type GlobeSurfaceValue = {
  value: number;
  ratio: number;
};

type CountryMedia = {
  iso3: string;
  imageUrl: string;
  sourceUrl: string;
  title: string;
  creator: string;
  license: string;
  licenseUrl: string | null;
};

type CountryMediaMode = "photo" | "satellite" | "street";

type CountryStreetMedia = {
  iso3: string;
  imageUrl: string;
  sourceUrl: string;
  title: string;
  date: string | null;
};

type CountryStreetStatus = "idle" | "loading" | "ready" | "empty" | "error";

type SatelliteTile = {
  key: string;
  url: string;
};

type SatelliteView = {
  date: string;
  effectiveYear: number;
  focusX: number;
  focusY: number;
  tiles: SatelliteTile[];
};

type CountryMediaAnchor = {
  lat: number;
  lng: number;
  altitude: number;
  countryName: string;
  media: CountryMedia;
};

type WikipediaSummary = {
  title?: string;
  description?: string;
  thumbnail?: { source?: string };
  originalimage?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
  coordinates?: { lat?: number; lon?: number };
};

type KartaViewPhoto = {
  id?: string;
  imageProcUrl?: string;
  imageLthUrl?: string;
  fileurlProc?: string;
  fileurlLTh?: string;
  fileurlTh?: string;
  lat?: string;
  lng?: string;
  shotDate?: string;
};

type KartaViewResponse = {
  result?: { data?: KartaViewPhoto[] };
};

type GlobeLight = {
  intensity?: number;
  color?: { set: (color: string | number) => void };
  position?: { set: (x: number, y: number, z: number) => void };
};

type GlobeComponent = typeof import("react-globe.gl").default;
type CameraPhase = "idle" | "entering" | CameraFlightStep["phase"];
type OpenMenu = "period" | "country" | "metric" | null;
type TourStep = "overview" | "china" | "history" | "usa" | "wealth" | "india" | "complete";

type HistoricalGlobePrototypeProps = {
  homeHref?: string | null;
};

const YEAR_PRESETS = [2004, 2000, 1975, 1950, 1925, 1900] as const;

const TOUR_STEP_META: Record<TourStep, { label: string }> = {
  overview: { label: "全球总览" },
  china: { label: "亚洲人口重心" },
  history: { label: "历史年份回放" },
  usa: { label: "北美镜头切换" },
  wealth: { label: "人均 GDP 对比" },
  india: { label: "南亚增长节点" },
  complete: { label: "手动探索" },
};

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return reduced;
}

function useGlobeSize(stageRef: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 900, height: 720 });

  useLayoutEffect(() => {
    const element = stageRef.current;
    if (!element) return;

    const update = () => {
      const bounds = element.getBoundingClientRect();
      setSize({
        width: Math.max(320, Math.round(bounds.width)),
        height: Math.max(520, Math.round(bounds.height)),
      });
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [stageRef]);

  return size;
}

const BUILDING_CLUSTER = [
  { latOffset: 0, lngOffset: 0, height: 1, width: 1 },
  { latOffset: 0.42, lngOffset: -0.5, height: 0.72, width: 0.82 },
  { latOffset: -0.38, lngOffset: 0.52, height: 0.54, width: 0.72 },
] as const;

function createCountryMediaElement(raw: object): HTMLElement {
  const anchorData = raw as CountryMediaAnchor;
  const anchor = document.createElement("div");
  anchor.className = "globe-country-media-anchor";
  anchor.setAttribute("aria-hidden", "true");

  const card = document.createElement("div");
  card.className = "globe-country-media-marker";

  const image = document.createElement("img");
  image.className = "globe-country-media-marker-image";
  image.src = anchorData.media.imageUrl;
  image.alt = "";
  image.loading = "eager";
  image.decoding = "async";
  image.referrerPolicy = "no-referrer";
  image.addEventListener("error", () => anchor.remove(), { once: true });

  const label = document.createElement("span");
  label.className = "globe-country-media-marker-label";
  label.textContent = anchorData.countryName;

  card.append(image, label);
  anchor.append(card);
  return anchor;
}

function buildSatelliteView(lat: number, lng: number, selectedYear: number): SatelliteView {
  const effectiveYear = Math.max(2000, selectedYear);
  const date = `${effectiveYear}-06-15`;
  const scale = 2 ** SATELLITE_ZOOM;
  const safeLatitude = Math.max(-85.0511, Math.min(85.0511, lat));
  const latitudeRadians = (safeLatitude * Math.PI) / 180;
  const tileX = ((lng + 180) / 360) * scale;
  const tileY =
    ((1 - Math.log(Math.tan(latitudeRadians) + 1 / Math.cos(latitudeRadians)) / Math.PI) / 2) *
    scale;
  const centerX = Math.floor(tileX);
  const centerY = Math.floor(tileY);
  const tiles: SatelliteTile[] = [];

  for (let yOffset = -1; yOffset <= 1; yOffset += 1) {
    for (let xOffset = -1; xOffset <= 1; xOffset += 1) {
      const x = (((centerX + xOffset) % scale) + scale) % scale;
      const y = Math.max(0, Math.min(scale - 1, centerY + yOffset));
      tiles.push({
        key: `${x}-${y}`,
        url: `${NASA_GIBS_TILE_API}/${NASA_GIBS_LAYER}/default/${date}/GoogleMapsCompatible_Level9/${SATELLITE_ZOOM}/${y}/${x}.jpg`,
      });
    }
  }

  return {
    date,
    effectiveYear,
    focusX: SATELLITE_TILE_SIZE + (tileX - centerX) * SATELLITE_TILE_SIZE,
    focusY: SATELLITE_TILE_SIZE + (tileY - centerY) * SATELLITE_TILE_SIZE,
    tiles,
  };
}

export function HistoricalGlobePrototype({
  homeHref = withBasePath(""),
}: HistoricalGlobePrototypeProps = {}) {
  const [Globe, setGlobe] = useState<GlobeComponent | null>(null);
  const [globeError, setGlobeError] = useState<string | null>(null);
  const [shapes, setShapes] = useState<GlobeShape[]>([]);
  const [metric, setMetric] = useState<MetricId>("population");
  const [year, setYear] = useState(2004);
  const [selectedIso3, setSelectedIso3] = useState<string | null>(null);
  const [panelIso3, setPanelIso3] = useState<string | null>(null);
  const [hoveredIso3, setHoveredIso3] = useState<string | null>(null);
  const [globeReady, setGlobeReady] = useState(false);
  const [cameraPhase, setCameraPhase] = useState<CameraPhase>("idle");
  const [revealedIso3, setRevealedIso3] = useState<ReadonlySet<string> | null>(null);
  const [pointsTransitionDuration, setPointsTransitionDuration] = useState(720);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [countryMedia, setCountryMedia] = useState<CountryMedia | null>(null);
  const [countryMediaLoading, setCountryMediaLoading] = useState(false);
  const [countryMediaImageError, setCountryMediaImageError] = useState(false);
  const [countryMediaMode, setCountryMediaMode] = useState<CountryMediaMode>("photo");
  const [streetMedia, setStreetMedia] = useState<CountryStreetMedia | null>(null);
  const [streetMediaStatus, setStreetMediaStatus] = useState<CountryStreetStatus>("idle");
  const [satelliteImageError, setSatelliteImageError] = useState(false);
  const [tourRunning, setTourRunning] = useState(true);
  const [tourStep, setTourStep] = useState<TourStep>("overview");
  const [tourRunId, setTourRunId] = useState(0);
  const stageRef = useRef<HTMLElement>(null);
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const cameraTimersRef = useRef<number[]>([]);
  const cameraSequenceRef = useRef(0);
  const waveTimersRef = useRef<number[]>([]);
  const waveSequenceRef = useRef(0);
  const yearSettleTimerRef = useRef<number | null>(null);
  const yearPointerActiveRef = useRef(false);
  const dataTransitionModeRef = useRef<"wave" | "scrub">("wave");
  const pointsRef = useRef<GlobePoint[]>([]);
  const lastDataKeyRef = useRef("");
  const demoTimersRef = useRef<number[]>([]);
  const countryMediaCacheRef = useRef(new Map<string, CountryMedia>());
  const streetMediaCacheRef = useRef(new Map<string, CountryStreetMedia>());
  const demoActionsRef = useRef<{
    flyHome: () => void;
    flyToCountry: (shape: GlobeShape) => void;
  } | null>(null);
  const reducedMotion = useReducedMotion();
  const size = useGlobeSize(stageRef);
  const { historicalData, dataError } = useAtlasData();

  useEffect(() => {
    let active = true;
    import("react-globe.gl")
      .then((module) => {
        if (active) setGlobe(() => module.default);
      })
      .catch((error: unknown) => {
        console.error(error);
        if (active) setGlobeError("3D 地球组件加载失败，请刷新页面后重试。");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(withBasePath("geo/countries-50m.json"))
      .then((response) => {
        if (!response.ok) throw new Error("地图边界加载失败");
        return response.json() as Promise<Topology<{ countries: GeometryCollection }>>;
      })
      .then((topology) => {
        if (!active) return;
        const collection = feature(topology, topology.objects.countries) as FeatureCollection<
          CountryGeometry,
          { name: string }
        >;
        const uniqueShapes = new Map<string, GlobeShape>();
        collection.features.forEach((countryFeature) => {
          const name = countryFeature.properties?.name ?? "";
          if (HIDDEN_NE_NAMES.has(name)) return;
          const country = lookupCountry(countryFeature.id, name);
          if (!country || uniqueShapes.has(country.iso3)) return;
          const [lng, lat] = geoCentroid(countryFeature);
          uniqueShapes.set(country.iso3, { country, feature: countryFeature, lat, lng });
        });
        setShapes([...uniqueShapes.values()]);
      })
      .catch((error: unknown) => {
        console.error(error);
        if (active) setGlobeError("地图边界加载失败，请刷新页面后重试。");
      });
    return () => {
      active = false;
    };
  }, []);

  const points = useMemo<GlobePoint[]>(() => {
    if (!historicalData) return [];
    const available = shapes.flatMap((shape) => {
      const value = metricValue(shape.country, metric, year, historicalData, null);
      return value == null ? [] : [{ shape, value }];
    });
    const maximum = Math.max(...available.map((entry) => entry.value), 1);

    return available.map(({ shape, value }) => {
      const ratio = Math.pow(Math.max(value, 0) / maximum, 0.42);
      return {
        ...shape,
        iso3: shape.country.iso3,
        name: countryNameZh(shape.country),
        value,
        ratio,
        altitude: 0.012 + ratio * 0.09,
        radius: 0.3 + ratio * 0.54,
      };
    });
  }, [historicalData, metric, shapes, year]);

  const rankedPoints = useMemo(() => [...points].sort((a, b) => b.value - a.value), [points]);

  useEffect(() => {
    pointsRef.current = points;
  }, [points]);

  const buildings = useMemo<GlobeBuilding[]>(() => {
    return points.flatMap((point) => {
      const count = point.ratio > 0.72 ? 3 : point.ratio > 0.42 ? 2 : 1;
      return BUILDING_CLUSTER.slice(0, count).map((tower, index) => {
        const latitudeScale = Math.max(0.38, Math.cos((point.lat * Math.PI) / 180));
        const lat = Math.max(-82, Math.min(82, point.lat + tower.latOffset));
        const lng = point.lng + tower.lngOffset / latitudeScale;
        return {
          ...point,
          buildingId: `${point.iso3}-${index}`,
          lat,
          lng,
          altitude: Math.max(0.008, point.altitude * tower.height),
          radius: Math.max(0.22, point.radius * tower.width),
        };
      });
    });
  }, [points]);

  const displayedBuildings = useMemo<GlobeBuilding[]>(() => {
    if (revealedIso3 == null) return buildings;
    return buildings.map((building) =>
      revealedIso3.has(building.iso3)
        ? building
        : {
            ...building,
            altitude: 0.008,
          },
    );
  }, [buildings, revealedIso3]);

  const valueByIso3 = useMemo(() => {
    const lookup = new Map<string, GlobeSurfaceValue>();
    points.forEach((point) => lookup.set(point.iso3, { value: point.value, ratio: point.ratio }));
    return lookup;
  }, [points]);

  const selectedShape = useMemo(
    () => shapes.find((shape) => shape.country.iso3 === selectedIso3) ?? null,
    [selectedIso3, shapes],
  );

  const panelShape = useMemo(
    () => shapes.find((shape) => shape.country.iso3 === panelIso3) ?? null,
    [panelIso3, shapes],
  );

  const selectedPoint = useMemo(
    () => points.find((point) => point.iso3 === selectedIso3) ?? null,
    [points, selectedIso3],
  );

  useEffect(() => {
    setCountryMediaMode("photo");
    setCountryMediaImageError(false);
    setStreetMedia(null);
    setStreetMediaStatus("idle");
    setSatelliteImageError(false);
  }, [selectedShape?.country.iso3]);

  useEffect(() => {
    const country = selectedShape?.country;
    if (!country) {
      setCountryMedia(null);
      setCountryMediaLoading(false);
      setCountryMediaImageError(false);
      return;
    }

    const cacheKey = `${COUNTRY_MEDIA_CACHE_VERSION}:${country.iso3}`;
    const cached = countryMediaCacheRef.current.get(cacheKey);
    if (cached) {
      setCountryMedia(cached);
      setCountryMediaLoading(false);
      setCountryMediaImageError(false);
      return;
    }

    const controller = new AbortController();
    setCountryMedia(null);
    setCountryMediaLoading(true);
    setCountryMediaImageError(false);

    const articleCandidates = [
      {
        title: `${country.capital}, ${country.name}`,
        label: `${countryNameZh(country)}首都：${country.capital}`,
      },
      {
        title: country.capital,
        label: `${countryNameZh(country)}首都：${country.capital}`,
      },
      {
        title: country.name,
        label: `${countryNameZh(country)}国家影像`,
      },
    ];

    const loadMedia = async () => {
      for (const candidate of articleCandidates) {
        const endpoint = `${WIKIPEDIA_SUMMARY_API}${encodeURIComponent(candidate.title.replaceAll(" ", "_"))}`;
        try {
          const response = await fetch(endpoint, {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          });
          if (!response.ok) continue;
          const summary = (await response.json()) as WikipediaSummary;
          const imageUrl = summary.thumbnail?.source ?? summary.originalimage?.source;
          const sourceUrl = summary.content_urls?.desktop?.page;
          if (!imageUrl || !sourceUrl) continue;

          const media: CountryMedia = {
            iso3: country.iso3,
            imageUrl,
            sourceUrl,
            title: candidate.label,
            creator: "Wikipedia / Wikimedia Commons",
            license: "开放许可",
            licenseUrl: "https://commons.wikimedia.org/wiki/Commons:Licensing",
          };
          countryMediaCacheRef.current.set(cacheKey, media);
          setCountryMedia(media);
          setCountryMediaLoading(false);
          return;
        } catch (error: unknown) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      setCountryMedia(null);
      setCountryMediaLoading(false);
    };

    void loadMedia();

    return () => controller.abort();
  }, [selectedShape]);

  useEffect(() => {
    if (countryMediaMode !== "street" || !selectedShape) return;

    const { country } = selectedShape;
    const cached = streetMediaCacheRef.current.get(country.iso3);
    if (cached) {
      setStreetMedia(cached);
      setStreetMediaStatus("ready");
      return;
    }

    const controller = new AbortController();
    setStreetMedia(null);
    setStreetMediaStatus("loading");

    const loadStreetMedia = async () => {
      let latitude = selectedShape.lat;
      let longitude = selectedShape.lng;
      const capitalTitles = [`${country.capital}, ${country.name}`, country.capital];

      for (const capitalTitle of capitalTitles) {
        try {
          const endpoint = `${WIKIPEDIA_SUMMARY_API}${encodeURIComponent(capitalTitle.replaceAll(" ", "_"))}`;
          const response = await fetch(endpoint, {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          });
          if (!response.ok) continue;
          const summary = (await response.json()) as WikipediaSummary;
          if (summary.coordinates?.lat == null || summary.coordinates.lon == null) continue;
          latitude = summary.coordinates.lat;
          longitude = summary.coordinates.lon;
          break;
        } catch (error: unknown) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }

      try {
        const query = new URLSearchParams({
          lat: latitude.toFixed(6),
          lng: longitude.toFixed(6),
          radius: "500",
        });
        const response = await fetch(`${KARTAVIEW_PHOTO_API}?${query}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error(`KartaView ${response.status}`);
        const payload = (await response.json()) as KartaViewResponse;
        const photo = payload.result?.data?.find(
          (item) =>
            item.imageProcUrl ||
            item.imageLthUrl ||
            item.fileurlProc ||
            item.fileurlLTh ||
            item.fileurlTh,
        );
        const imageUrl =
          photo?.imageProcUrl ??
          photo?.imageLthUrl ??
          photo?.fileurlProc ??
          photo?.fileurlLTh ??
          photo?.fileurlTh;

        if (!photo || !imageUrl) {
          setStreetMediaStatus("empty");
          return;
        }

        const photoLatitude = Number(photo.lat) || latitude;
        const photoLongitude = Number(photo.lng) || longitude;
        const media: CountryStreetMedia = {
          iso3: country.iso3,
          imageUrl,
          sourceUrl: `https://kartaview.org/map/@${photoLatitude},${photoLongitude},18z`,
          title: `${countryNameZh(country)}首都街景`,
          date: photo.shotDate?.slice(0, 10) ?? null,
        };
        streetMediaCacheRef.current.set(country.iso3, media);
        setStreetMedia(media);
        setStreetMediaStatus("ready");
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error(error);
        setStreetMediaStatus("error");
      }
    };

    void loadStreetMedia();
    return () => controller.abort();
  }, [countryMediaMode, selectedShape]);

  const satelliteView = useMemo(
    () => (selectedShape ? buildSatelliteView(selectedShape.lat, selectedShape.lng, year) : null),
    [selectedShape, year],
  );

  useEffect(() => {
    setSatelliteImageError(false);
  }, [satelliteView?.date, selectedShape?.country.iso3]);

  const countryMediaAnchors = useMemo<CountryMediaAnchor[]>(() => {
    if (!selectedShape || !countryMedia || countryMedia.iso3 !== selectedShape.country.iso3) {
      return [];
    }
    if (size.width < 640) return [];
    return [
      {
        lat: selectedShape.lat,
        lng: selectedShape.lng,
        altitude: 0.2,
        countryName: countryNameZh(selectedShape.country),
        media: countryMedia,
      },
    ];
  }, [countryMedia, selectedShape, size.width]);

  const labels = useMemo<GlobeLabel[]>(() => {
    const labelCount = size.width < 640 ? 3 : 5;
    const topPoints = rankedPoints.slice(0, labelCount);
    const visiblePoints =
      selectedPoint && !topPoints.some((point) => point.iso3 === selectedPoint.iso3)
        ? [...topPoints, selectedPoint]
        : topPoints;

    return visiblePoints.map((point) => {
      const rank = rankedPoints.findIndex((ranked) => ranked.iso3 === point.iso3) + 1;
      return {
        ...point,
        rank,
        label: point.name,
        labelAltitude: point.altitude + 0.018,
      };
    });
  }, [rankedPoints, selectedPoint, size.width]);

  const selectedValues = useMemo(
    () =>
      METRIC_LIST.map((definition) => ({
        definition,
        value:
          panelShape && historicalData
            ? metricValue(panelShape.country, definition.id, year, historicalData, null)
            : null,
      })),
    [historicalData, panelShape, year],
  );

  const aggregateForYear = useCallback(
    (metricId: MetricId, targetYear: number) => {
      if (!historicalData) return null;
      const entries = shapes.flatMap((shape) => {
        const value = metricValue(shape.country, metricId, targetYear, historicalData, null);
        if (value == null) return [];
        const weight =
          metricId === "gdp_per_capita"
            ? metricValue(shape.country, "population", targetYear, historicalData, null)
            : null;
        return [{ value, weight }];
      });
      return aggregateDashboardValues(metricId, entries);
    },
    [historicalData, shapes],
  );

  const globalValue = useMemo(
    () => aggregateForYear(metric, year),
    [aggregateForYear, metric, year],
  );
  const globalPreviousValue = useMemo(
    () => aggregateForYear(metric, Math.max(1900, year - 1)),
    [aggregateForYear, metric, year],
  );

  const selectedPreviousValue = useMemo(() => {
    if (!selectedShape || !historicalData || year <= 1900) return null;
    return metricValue(selectedShape.country, metric, year - 1, historicalData, null);
  }, [historicalData, metric, selectedShape, year]);

  const headlineValue = selectedPoint?.value ?? globalValue;
  const headlinePreviousValue = selectedPoint ? selectedPreviousValue : globalPreviousValue;
  const headlineChange = percentChange(headlineValue, headlinePreviousValue);
  const headlineLabel = selectedPoint
    ? `${selectedPoint.name} ${METRICS[metric].label}`
    : `全球${METRICS[metric].label}`;

  const globalTrend = useMemo(() => {
    const years = buildTrendYears(year, 1900, 14);
    const rows = years.flatMap((trendYear) => {
      const value = aggregateForYear(metric, trendYear);
      return value == null ? [] : [{ year: trendYear, value }];
    });
    const heights = normalizedSeries(rows.map((row) => row.value));
    return rows.map((row, index) => ({ ...row, height: heights[index] ?? 0 }));
  }, [aggregateForYear, metric, year]);

  const selectedTrend = useMemo(() => {
    if (!panelShape || !historicalData) return [];
    const rows = buildTrendYears(year, 1900, 14).flatMap((trendYear) => {
      const value = metricValue(panelShape.country, metric, trendYear, historicalData, null);
      return value == null ? [] : [{ year: trendYear, value }];
    });
    const heights = normalizedSeries(rows.map((row) => row.value));
    return rows.map((row, index) => ({ ...row, height: heights[index] ?? 0 }));
  }, [historicalData, metric, panelShape, year]);

  const distribution = useMemo(() => {
    if (!rankedPoints.length) return null;
    const ascending = rankedPoints.map((point) => point.value).sort((a, b) => a - b);
    const minimum = ascending[0] ?? 0;
    const maximum = ascending.at(-1) ?? minimum;
    const median = ascending[Math.floor(ascending.length / 2)] ?? minimum;
    const focus = selectedPoint?.value ?? median;
    const span = maximum - minimum;
    return {
      minimum,
      maximum,
      median,
      focus,
      focusPosition: span > 0 ? ((focus - minimum) / span) * 100 : 50,
    };
  }, [rankedPoints, selectedPoint]);

  const countryMenuPoints = useMemo(() => {
    const top = rankedPoints.slice(0, 9);
    if (selectedPoint && !top.some((point) => point.iso3 === selectedPoint.iso3)) {
      return [selectedPoint, ...top.slice(0, 8)];
    }
    return top;
  }, [rankedPoints, selectedPoint]);

  const rankByIso3 = useMemo(
    () => new Map(rankedPoints.map((point, index) => [point.iso3, index + 1])),
    [rankedPoints],
  );

  const beginCameraSequence = useCallback(() => {
    cameraSequenceRef.current += 1;
    cameraTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    cameraTimersRef.current = [];
    return cameraSequenceRef.current;
  }, []);

  const queueCameraAction = useCallback((sequence: number, delay: number, action: () => void) => {
    const timer = window.setTimeout(() => {
      if (cameraSequenceRef.current === sequence) action();
    }, delay);
    cameraTimersRef.current.push(timer);
  }, []);

  const playCameraSteps = useCallback(
    (
      steps: CameraFlightStep[],
      onStep: (step: CameraFlightStep) => void,
      onComplete: () => void,
    ) => {
      const sequence = beginCameraSequence();
      let elapsed = 0;

      steps.forEach((step, index) => {
        const play = () => {
          const instance = globeRef.current;
          if (!instance) return;
          onStep(step);
          instance.pointOfView(step.view, step.duration);
        };

        if (index === 0) play();
        else queueCameraAction(sequence, elapsed, play);
        elapsed += step.duration;
      });

      queueCameraAction(sequence, elapsed, onComplete);
    },
    [beginCameraSequence, queueCameraAction],
  );

  const beginWaveSequence = useCallback(() => {
    waveSequenceRef.current += 1;
    waveTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    waveTimersRef.current = [];
    return waveSequenceRef.current;
  }, []);

  const queueWaveAction = useCallback((sequence: number, delay: number, action: () => void) => {
    const timer = window.setTimeout(() => {
      if (waveSequenceRef.current === sequence) action();
    }, delay);
    waveTimersRef.current.push(timer);
  }, []);

  const startDataWave = useCallback(
    (wavePoints: readonly GlobePoint[]) => {
      const sequence = beginWaveSequence();
      if (reducedMotion || !wavePoints.length) {
        setPointsTransitionDuration(0);
        setRevealedIso3(null);
        return;
      }

      const currentView = globeRef.current?.pointOfView() ?? HOME_GLOBE_VIEW;
      const origin = selectedShape ?? currentView;
      const compact = size.width < 640;
      const bands = buildSpatialWaveBands(wavePoints, origin, compact ? 5 : 7);
      const collapseDuration = compact ? 100 : 140;
      const bandInterval = compact ? 52 : 72;

      setPointsTransitionDuration(collapseDuration);
      setRevealedIso3(new Set());

      bands.forEach((band, index) => {
        queueWaveAction(sequence, collapseDuration + index * bandInterval, () => {
          setPointsTransitionDuration(compact ? 160 : 220);
          setRevealedIso3((current) => {
            const next = new Set(current ?? []);
            band.forEach((iso3) => next.add(iso3));
            return next;
          });
        });
      });

      const finishDelay = collapseDuration + bands.length * bandInterval + (compact ? 180 : 240);
      queueWaveAction(sequence, finishDelay, () => {
        setRevealedIso3(null);
        setPointsTransitionDuration(720);
      });
    },
    [beginWaveSequence, queueWaveAction, reducedMotion, selectedShape, size.width],
  );

  useEffect(() => {
    if (!globeReady || !points.length) return;
    const dataKey = `${metric}:${year}:${points.length}`;
    if (lastDataKeyRef.current === dataKey) return;
    lastDataKeyRef.current = dataKey;

    if (dataTransitionModeRef.current === "scrub") {
      beginWaveSequence();
      setPointsTransitionDuration(reducedMotion ? 0 : 180);
      setRevealedIso3(null);
      return;
    }

    startDataWave(points);
  }, [beginWaveSequence, globeReady, metric, points, reducedMotion, startDataWave, year]);

  const queueYearWave = useCallback(
    (delay = 0) => {
      if (yearSettleTimerRef.current != null) {
        window.clearTimeout(yearSettleTimerRef.current);
      }
      yearSettleTimerRef.current = window.setTimeout(() => {
        dataTransitionModeRef.current = "wave";
        startDataWave(pointsRef.current);
        yearSettleTimerRef.current = null;
      }, delay);
    },
    [startDataWave],
  );

  const handleMetricChange = useCallback((nextMetric: MetricId) => {
    dataTransitionModeRef.current = "wave";
    setMetric(nextMetric);
  }, []);

  const handleYearInput = useCallback(
    (nextYear: number) => {
      dataTransitionModeRef.current = "scrub";
      setYear(nextYear);
      if (yearSettleTimerRef.current != null) {
        window.clearTimeout(yearSettleTimerRef.current);
        yearSettleTimerRef.current = null;
      }
      if (!yearPointerActiveRef.current) queueYearWave(180);
    },
    [queueYearWave],
  );

  const settleYearInput = useCallback(() => {
    yearPointerActiveRef.current = false;
    queueYearWave();
  }, [queueYearWave]);

  const flyToCountry = useCallback(
    (shape: GlobeShape) => {
      const instance = globeRef.current;
      const iso3 = shape.country.iso3;
      setHoveredIso3(null);
      setPanelIso3(null);

      if (!instance || reducedMotion) {
        beginCameraSequence();
        setSelectedIso3(iso3);
        setPanelIso3(iso3);
        setCameraPhase("idle");
        instance?.pointOfView({ lat: shape.lat, lng: shape.lng, altitude: 1.5 }, 0);
        return;
      }

      if (panelIso3 === iso3 && cameraPhase === "idle") return;
      instance.controls().autoRotate = false;
      const current = instance.pointOfView() as GlobeView;
      const steps = buildCameraFlight(
        current,
        { lat: shape.lat, lng: shape.lng, altitude: 1.5 },
        size.width < 640,
      );

      playCameraSteps(
        steps,
        (step) => {
          setCameraPhase(step.phase);
          if (step.phase === "travelling") setSelectedIso3(iso3);
        },
        () => {
          setSelectedIso3(iso3);
          setPanelIso3(iso3);
          setCameraPhase("idle");
        },
      );
    },
    [beginCameraSequence, cameraPhase, panelIso3, playCameraSteps, reducedMotion, size.width],
  );

  const flyHome = useCallback(() => {
    const instance = globeRef.current;
    setHoveredIso3(null);
    setPanelIso3(null);
    setSelectedIso3(null);

    if (!instance || reducedMotion) {
      beginCameraSequence();
      setCameraPhase("idle");
      instance?.pointOfView(HOME_GLOBE_VIEW, 0);
      return;
    }

    instance.controls().autoRotate = false;
    const steps = buildCameraFlight(
      instance.pointOfView() as GlobeView,
      HOME_GLOBE_VIEW,
      size.width < 640,
    );
    playCameraSteps(
      steps,
      (step) => setCameraPhase(step.phase),
      () => setCameraPhase("idle"),
    );
  }, [beginCameraSequence, playCameraSteps, reducedMotion, size.width]);

  useEffect(() => {
    demoActionsRef.current = { flyHome, flyToCountry };
  }, [flyHome, flyToCountry]);

  const clearDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    demoTimersRef.current = [];
  }, []);

  const pauseTour = useCallback(() => {
    clearDemoTimers();
    setTourRunning(false);
    setTourStep("complete");
  }, [clearDemoTimers]);

  const restartTour = useCallback(() => {
    clearDemoTimers();
    setOpenMenu(null);
    setTourStep("overview");
    dataTransitionModeRef.current = "wave";
    setMetric("population");
    setYear(2004);
    demoActionsRef.current?.flyHome();
    setTourRunning(true);
    setTourRunId((current) => current + 1);
  }, [clearDemoTimers]);

  useEffect(() => {
    clearDemoTimers();
    if (!tourRunning || reducedMotion || !globeReady || !shapes.length) return;

    const country = (iso3: string) => shapes.find((shape) => shape.country.iso3 === iso3) ?? null;
    const china = country("CHN");
    const unitedStates = country("USA");
    const india = country("IND");
    const schedule = (delay: number, action: () => void) => {
      const timer = window.setTimeout(action, delay);
      demoTimersRef.current.push(timer);
    };

    schedule(2200, () => {
      setTourStep("china");
      if (china) demoActionsRef.current?.flyToCountry(china);
    });
    schedule(7000, () => {
      setTourStep("history");
      dataTransitionModeRef.current = "wave";
      setYear(1950);
    });
    schedule(10400, () => {
      setTourStep("usa");
      if (unitedStates) demoActionsRef.current?.flyToCountry(unitedStates);
    });
    schedule(14800, () => {
      setTourStep("wealth");
      dataTransitionModeRef.current = "wave";
      setMetric("gdp_per_capita");
    });
    schedule(18600, () => {
      setTourStep("india");
      if (india) demoActionsRef.current?.flyToCountry(india);
    });
    schedule(23000, () => {
      setTourStep("complete");
      dataTransitionModeRef.current = "wave";
      setMetric("population");
      setYear(2004);
      demoActionsRef.current?.flyHome();
      setTourRunning(false);
    });

    return clearDemoTimers;
  }, [clearDemoTimers, globeReady, reducedMotion, shapes, tourRunId, tourRunning]);

  const configureGlobe = useCallback(() => {
    const instance = globeRef.current;
    if (!instance) return;
    const controls = instance.controls();
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.13;
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.minDistance = 135;
    controls.maxDistance = 420;
    instance.renderer().setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    instance.renderer().setSize(size.width, size.height);
    const lights = instance.lights() as GlobeLight[];
    lights.forEach((light, index) => {
      if (index === 0) {
        light.intensity = 1.55;
        light.color?.set("#b7c8cf");
      }
      if (index === 1) {
        light.intensity = 1.72;
        light.color?.set("#f2d9a6");
        light.position?.set(-120, 80, 140);
      }
      if (index === 2) {
        light.intensity = 0.78;
        light.color?.set("#6ea6bb");
        light.position?.set(160, -50, -110);
      }
    });

    setGlobeReady(true);
    if (reducedMotion) {
      instance.pointOfView(HOME_GLOBE_VIEW, 0);
      setCameraPhase("idle");
      return;
    }

    const sequence = beginCameraSequence();
    setCameraPhase("entering");
    instance.pointOfView({ ...HOME_GLOBE_VIEW, altitude: size.width < 640 ? 1.78 : 2.08 }, 0);
    queueCameraAction(sequence, 32, () => instance.pointOfView(HOME_GLOBE_VIEW, 900));
    queueCameraAction(sequence, 950, () => setCameraPhase("idle"));
  }, [beginCameraSequence, queueCameraAction, reducedMotion, size.height, size.width]);

  useEffect(() => {
    const instance = globeRef.current;
    if (!instance || !globeReady) return;
    instance.controls().autoRotate =
      !reducedMotion && cameraPhase === "idle" && !selectedIso3 && !hoveredIso3;
  }, [cameraPhase, globeReady, hoveredIso3, reducedMotion, selectedIso3]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
      if (isTyping && event.key !== "Escape") return;
      if (event.key === "?" && !isTyping) {
        event.preventDefault();
        pauseTour();
        setHelpOpen(true);
        return;
      }
      if (event.key.toLowerCase() === "r") {
        restartTour();
        return;
      }
      if (event.key !== "Escape") return;
      if (helpOpen) {
        setHelpOpen(false);
        return;
      }
      if (openMenu) {
        setOpenMenu(null);
        return;
      }
      if (selectedIso3) flyHome();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [flyHome, helpOpen, openMenu, pauseTour, restartTour, selectedIso3]);

  useEffect(
    () => () => {
      beginCameraSequence();
      beginWaveSequence();
      clearDemoTimers();
      if (yearSettleTimerRef.current != null) {
        window.clearTimeout(yearSettleTimerRef.current);
      }
    },
    [beginCameraSequence, beginWaveSequence, clearDemoTimers],
  );

  const hoverCountry = useCallback((raw: GlobeShape | null) => {
    setHoveredIso3(raw?.country.iso3 ?? null);
  }, []);

  const selectNearestCountry = useCallback(
    (lat: number, lng: number) => {
      let nearest: GlobeShape | null = null;
      let nearestDistance = Number.POSITIVE_INFINITY;

      shapes.forEach((shape) => {
        const distance = geoDistance([lng, lat], [shape.lng, shape.lat]);
        if (distance < nearestDistance) {
          nearest = shape;
          nearestDistance = distance;
        }
      });

      if (nearest && nearestDistance <= 0.55) flyToCountry(nearest);
      else if (selectedIso3) flyHome();
    },
    [flyHome, flyToCountry, selectedIso3, shapes],
  );

  const statusMessage = globeError ?? dataError;

  return (
    <main
      className="globe-prototype relative min-h-[100dvh] overflow-hidden text-foreground"
      data-camera-phase={cameraPhase}
      data-tour-state={tourRunning ? "running" : "paused"}
      data-tour-step={tourStep}
      onPointerDown={tourRunning ? pauseTour : undefined}
      onWheel={tourRunning ? pauseTour : undefined}
      onTouchStart={tourRunning ? pauseTour : undefined}
    >
      <section
        ref={stageRef}
        className="globe-prototype-stage globe-solo-stage absolute inset-0 overflow-hidden"
        aria-label={`${year} 年${METRICS[metric].label}三维地球视图`}
        aria-busy={cameraPhase !== "idle" || revealedIso3 != null}
      >
        <div
          className="globe-prototype-vignette pointer-events-none absolute inset-0"
          aria-hidden="true"
        />

        {openMenu ? (
          <button
            type="button"
            aria-label="关闭选择菜单"
            className="absolute inset-0 z-[2] cursor-default"
            onClick={() => setOpenMenu(null)}
          />
        ) : null}

        <header className="globe-dashboard-header absolute inset-x-4 top-4 z-[3] flex h-14 items-center gap-3 rounded-2xl border border-border bg-card/82 px-3 backdrop-blur-xl md:inset-x-6 md:px-4">
          <div className="globe-dashboard-brand flex min-w-0 items-center gap-3 px-2 py-1.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/12 font-mono text-[10px] font-semibold text-primary">
              BC
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-none">百年变迁</span>
              <span className="mt-1 block truncate text-[10px] text-muted-foreground">
                全球历史地球 / 1900-2004
              </span>
            </span>
          </div>

          <nav
            className="globe-dashboard-tabs mx-auto hidden min-w-0 items-center rounded-xl border border-border bg-background/38 p-1 sm:flex"
            aria-label="数据指标"
          >
            {METRIC_LIST.map((definition) => (
              <button
                key={definition.id}
                type="button"
                aria-current={metric === definition.id ? "page" : undefined}
                onClick={() => {
                  pauseTour();
                  handleMetricChange(definition.id);
                }}
                className={cn(
                  "globe-data-tab whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-medium transition-[background-color,color,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  metric === definition.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                {definition.short}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <output
              htmlFor="globe-year"
              className="hidden font-mono text-sm font-medium text-primary tabular-nums sm:block"
            >
              {year}
            </output>
            <Dialog.Root open={helpOpen} onOpenChange={setHelpOpen}>
              <Dialog.Trigger asChild>
                <button
                  type="button"
                  aria-label="查看操作帮助"
                  title="操作帮助（?）"
                  className="inline-flex size-9 items-center justify-center rounded-xl border border-border text-muted-foreground transition-[background-color,color,transform] hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <CircleHelp className="size-3.5" aria-hidden="true" />
                </button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="globe-help-overlay fixed inset-0 z-50 bg-background/58 backdrop-blur-sm" />
                <Dialog.Content className="globe-help-dialog fixed left-1/2 top-1/2 z-[51] w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-popover/96 p-5 text-popover-foreground shadow-2xl backdrop-blur-2xl focus:outline-none sm:p-6">
                  <div className="flex items-start justify-between gap-6">
                    <div>
                      <Dialog.Title className="text-lg font-semibold">探索 3D 地球</Dialog.Title>
                      <Dialog.Description className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                        用地图、年份和指标共同观察一百年的全球变化。
                      </Dialog.Description>
                    </div>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        aria-label="关闭操作帮助"
                        className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground transition-[background-color,color,transform] hover:bg-secondary hover:text-foreground active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </Dialog.Close>
                  </div>

                  <div className="mt-5 grid gap-2 sm:grid-cols-2">
                    {[
                      { icon: Hand, title: "拖动地球", detail: "按住并拖动可旋转视角" },
                      { icon: ZoomIn, title: "缩放视野", detail: "滚轮或双指缩放地图" },
                      { icon: MousePointer2, title: "查看国家", detail: "点击国家或柱体打开资料" },
                      {
                        icon: SlidersHorizontal,
                        title: "比较时间",
                        detail: "拖动年份并切换数据指标",
                      },
                    ].map((item) => (
                      <div
                        key={item.title}
                        className="flex items-start gap-3 rounded-xl border border-border/80 bg-card/55 p-3"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
                          <item.icon className="size-3.5" aria-hidden="true" />
                        </span>
                        <span>
                          <span className="block text-xs font-medium">{item.title}</span>
                          <span className="mt-1 block text-[10px] leading-4 text-muted-foreground">
                            {item.detail}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="mt-4 font-mono text-[9px] text-muted-foreground">
                    快捷键：R 重新播放，Esc 返回全球，? 打开帮助
                  </p>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            {homeHref ? (
              <a
                href={homeHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-[11px] font-medium text-muted-foreground transition-[background-color,color,transform] hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                <span className="hidden md:inline">主地图</span>
              </a>
            ) : null}
          </div>
        </header>

        <div className="globe-filter-bar absolute left-4 top-[5.25rem] z-[4] flex items-start gap-2 md:left-6">
          <div className="relative">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={openMenu === "period"}
              onClick={() => {
                pauseTour();
                setOpenMenu((current) => (current === "period" ? null : "period"));
              }}
              className="globe-filter-button flex min-w-28 items-center justify-between gap-4 rounded-xl border border-border bg-card/82 px-3 py-2 text-left backdrop-blur-xl transition-[background-color,transform] hover:bg-secondary/85 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>
                <span className="block text-[9px] text-muted-foreground">时间</span>
                <span className="mt-0.5 block font-mono text-[11px] text-foreground">
                  {year} 年
                </span>
              </span>
              <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </button>
            {openMenu === "period" ? (
              <div
                role="listbox"
                aria-label="年份预设"
                className="globe-dropdown absolute left-0 top-[calc(100%+0.45rem)] w-40 overflow-hidden rounded-2xl border border-border bg-popover/96 p-1.5 backdrop-blur-xl"
              >
                {YEAR_PRESETS.map((preset, index) => (
                  <button
                    key={preset}
                    type="button"
                    role="option"
                    aria-selected={year === preset}
                    style={{ "--menu-index": index } as CSSProperties}
                    onClick={() => {
                      setOpenMenu(null);
                      dataTransitionModeRef.current = "wave";
                      setYear(preset);
                    }}
                    className={cn(
                      "globe-dropdown-row flex w-full items-center justify-between rounded-xl px-3 py-2 text-left font-mono text-[11px] transition-[background-color,color,transform] active:scale-[0.98]",
                      year === preset
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    <span>{preset}</span>
                    <span>{preset === 2004 ? "当前" : "历史"}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="relative">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={openMenu === "country"}
              onClick={() => {
                pauseTour();
                setOpenMenu((current) => (current === "country" ? null : "country"));
              }}
              className="globe-filter-button flex min-w-36 items-center justify-between gap-4 rounded-xl border border-border bg-card/82 px-3 py-2 text-left backdrop-blur-xl transition-[background-color,transform] hover:bg-secondary/85 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="min-w-0">
                <span className="block text-[9px] text-muted-foreground">定位</span>
                <span className="mt-0.5 block max-w-28 truncate text-[11px] text-foreground">
                  {selectedPoint?.name ?? "全球视图"}
                </span>
              </span>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
            {openMenu === "country" ? (
              <div
                role="listbox"
                aria-label="当前指标排名国家和地区"
                className="globe-dropdown absolute left-0 top-[calc(100%+0.45rem)] max-h-80 w-64 overflow-y-auto rounded-2xl border border-border bg-popover/96 p-1.5 backdrop-blur-xl"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={!selectedIso3}
                  onClick={() => {
                    setOpenMenu(null);
                    flyHome();
                  }}
                  className="globe-dropdown-row flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[11px] text-muted-foreground transition-[background-color,color,transform] hover:bg-secondary hover:text-foreground active:scale-[0.98]"
                >
                  <span>全球视图</span>
                  <span className="font-mono">ALL</span>
                </button>
                {countryMenuPoints.map((point, index) => (
                  <button
                    key={point.iso3}
                    type="button"
                    role="option"
                    aria-selected={selectedIso3 === point.iso3}
                    style={{ "--menu-index": index + 1 } as CSSProperties}
                    onClick={() => {
                      setOpenMenu(null);
                      flyToCountry(point);
                    }}
                    className={cn(
                      "globe-dropdown-row grid w-full grid-cols-[1.5rem_1fr_auto] items-center gap-2 rounded-xl px-3 py-2 text-left text-[11px] transition-[background-color,color,transform] active:scale-[0.98]",
                      selectedIso3 === point.iso3
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    <span className="font-mono text-[9px]">{rankByIso3.get(point.iso3)}</span>
                    <span className="truncate">{point.name}</span>
                    <span className="font-mono text-[9px]">{point.iso3}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="relative sm:hidden">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={openMenu === "metric"}
              onClick={() => {
                pauseTour();
                setOpenMenu((current) => (current === "metric" ? null : "metric"));
              }}
              className="globe-filter-button flex min-w-28 items-center justify-between gap-4 rounded-xl border border-border bg-card/82 px-3 py-2 text-left backdrop-blur-xl transition-[background-color,transform] hover:bg-secondary/85 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>
                <span className="block text-[9px] text-muted-foreground">指标</span>
                <span className="mt-0.5 block text-[11px] text-foreground">
                  {METRICS[metric].short}
                </span>
              </span>
              <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </button>
            {openMenu === "metric" ? (
              <div
                role="listbox"
                aria-label="数据指标"
                className="globe-dropdown absolute right-0 top-[calc(100%+0.45rem)] w-44 overflow-hidden rounded-2xl border border-border bg-popover/96 p-1.5 backdrop-blur-xl"
              >
                {METRIC_LIST.map((definition, index) => (
                  <button
                    key={definition.id}
                    type="button"
                    role="option"
                    aria-selected={metric === definition.id}
                    style={{ "--menu-index": index } as CSSProperties}
                    onClick={() => {
                      setOpenMenu(null);
                      handleMetricChange(definition.id);
                    }}
                    className={cn(
                      "globe-dropdown-row flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[11px] transition-[background-color,color,transform] active:scale-[0.98]",
                      metric === definition.id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    <span>{definition.short}</span>
                    <span className="font-mono text-[9px]">{definition.unit}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <section className="globe-headline pointer-events-none absolute left-4 top-[9.4rem] z-[2] max-w-[28rem] md:left-6 md:top-[9.8rem]">
          <p className="text-xs text-muted-foreground">{headlineLabel}</p>
          <p
            className="mt-1 font-mono text-4xl font-medium text-foreground tabular-nums md:text-6xl"
            aria-live="polite"
            aria-atomic="true"
          >
            <span
              key={`${selectedIso3 ?? "global"}-${metric}-${year}`}
              className="globe-value-swap inline-block"
            >
              {headlineValue == null ? "暂无数据" : formatMetricValue(metric, headlineValue)}
            </span>
          </p>
          <div className="mt-2 flex items-center gap-3 text-[10px] text-muted-foreground">
            <span>{year} 年</span>
            {headlineChange != null ? (
              <span className={headlineChange >= 0 ? "text-primary" : "text-destructive"}>
                较上年 {headlineChange >= 0 ? "+" : ""}
                {headlineChange.toFixed(2)}%
              </span>
            ) : null}
            <span>{points.length} 个国家和地区</span>
          </div>
        </section>

        <div
          key={`${tourRunId}-${tourStep}`}
          className="globe-tour-caption pointer-events-none absolute left-4 top-[18.25rem] z-[2] hidden rounded-xl border border-border bg-card/58 px-2.5 py-1.5 backdrop-blur-xl md:left-6 md:block"
          aria-hidden="true"
        >
          <span className="text-[8px] font-medium text-primary">自动导览</span>
          <span className="ml-1.5 text-[9px] text-muted-foreground">
            {TOUR_STEP_META[tourStep].label}
          </span>
        </div>

        {statusMessage ? (
          <div className="absolute inset-0 z-[2] flex items-center justify-center px-6 text-center">
            <p role="alert" className="max-w-md text-sm text-destructive">
              {statusMessage}
            </p>
          </div>
        ) : Globe && historicalData && shapes.length ? (
          <Globe
            ref={globeRef}
            width={size.width}
            height={size.height}
            backgroundColor="rgba(5, 12, 18, 0)"
            rendererConfig={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
            animateIn={false}
            waitForGlobeReady={false}
            globeImageUrl={EARTH_TEXTURE}
            bumpImageUrl={EARTH_TEXTURE}
            globeCurvatureResolution={3}
            showAtmosphere
            atmosphereColor="#8ec6d3"
            atmosphereAltitude={0.18}
            polygonsData={shapes}
            polygonGeoJsonGeometry={(raw) =>
              (raw as GlobeShape).feature.geometry as unknown as {
                type: string;
                coordinates: number[];
              }
            }
            polygonAltitude={(raw) =>
              0.003 +
              (valueByIso3.get((raw as GlobeShape).country.iso3)?.ratio ?? 0) * 0.036 +
              ((raw as GlobeShape).country.iso3 === selectedIso3 ? 0.012 : 0)
            }
            polygonCapColor={(raw) =>
              (raw as GlobeShape).country.iso3 === selectedIso3
                ? dataColorAlpha(
                    valueByIso3.get((raw as GlobeShape).country.iso3)?.ratio ?? 0,
                    0.5 + (valueByIso3.get((raw as GlobeShape).country.iso3)?.ratio ?? 0) * 0.28,
                  )
                : valueByIso3.has((raw as GlobeShape).country.iso3)
                  ? dataColorAlpha(
                      valueByIso3.get((raw as GlobeShape).country.iso3)?.ratio ?? 0,
                      0.13 + (valueByIso3.get((raw as GlobeShape).country.iso3)?.ratio ?? 0) * 0.48,
                    )
                  : "rgba(121, 139, 144, 0.045)"
            }
            polygonSideColor={(raw) =>
              valueByIso3.has((raw as GlobeShape).country.iso3)
                ? dataColorAlpha(
                    valueByIso3.get((raw as GlobeShape).country.iso3)?.ratio ?? 0,
                    0.08 + (valueByIso3.get((raw as GlobeShape).country.iso3)?.ratio ?? 0) * 0.3,
                  )
                : "rgba(7, 15, 20, 0.05)"
            }
            polygonStrokeColor={(raw) =>
              (raw as GlobeShape).country.iso3 === selectedIso3
                ? "rgba(241, 207, 138, 0.72)"
                : valueByIso3.has((raw as GlobeShape).country.iso3)
                  ? "rgba(235, 241, 238, 0.12)"
                  : "rgba(235, 241, 238, 0.035)"
            }
            polygonCapCurvatureResolution={4}
            polygonsTransitionDuration={reducedMotion ? 0 : 620}
            onPolygonClick={(raw) => {
              pauseTour();
              flyToCountry(raw as GlobeShape);
            }}
            onPolygonHover={(raw) => hoverCountry(raw as GlobeShape | null)}
            onGlobeClick={({ lat, lng }) => {
              pauseTour();
              selectNearestCountry(lat, lng);
            }}
            pointsData={displayedBuildings}
            pointLat="lat"
            pointLng="lng"
            pointAltitude="altitude"
            pointRadius="radius"
            pointColor={(raw) => {
              const ratio = (raw as GlobeBuilding).ratio;
              return dataColorAlpha(ratio, 0.5 + ratio * 0.46);
            }}
            pointResolution={5}
            pointsTransitionDuration={reducedMotion ? 0 : pointsTransitionDuration}
            pointLabel={(raw) => {
              const point = raw as GlobeBuilding;
              return `<div class="globe-hover-tooltip"><strong>${point.name}</strong><b>${formatMetricValue(metric, point.value)}</b><small>${year} 年 ${METRICS[metric].label}</small></div>`;
            }}
            onPointClick={(raw) => {
              pauseTour();
              flyToCountry(raw as GlobeBuilding);
            }}
            onPointHover={(raw) => hoverCountry(raw as GlobeBuilding | null)}
            labelsData={labels}
            labelLat="lat"
            labelLng="lng"
            labelAltitude="labelAltitude"
            labelText="label"
            labelSize={(raw) =>
              (raw as GlobeLabel).iso3 === selectedIso3
                ? size.width < 640
                  ? 0.42
                  : 0.52
                : size.width < 640
                  ? 0.34
                  : 0.44
            }
            labelColor={(raw) =>
              (raw as GlobeLabel).iso3 === selectedIso3
                ? "rgba(241, 207, 138, 1)"
                : "rgba(232, 239, 241, 0.9)"
            }
            labelIncludeDot
            labelDotRadius={(raw) => 0.07 + (raw as GlobeLabel).ratio * 0.08}
            labelDotOrientation={() => "top"}
            labelResolution={3}
            labelsTransitionDuration={420}
            onLabelClick={(raw) => {
              pauseTour();
              flyToCountry(raw as GlobeLabel);
            }}
            onLabelHover={(raw) => hoverCountry(raw as GlobeLabel | null)}
            htmlElementsData={countryMediaAnchors}
            htmlLat="lat"
            htmlLng="lng"
            htmlAltitude="altitude"
            htmlElement={createCountryMediaElement}
            htmlTransitionDuration={reducedMotion ? 0 : 520}
            htmlElementVisibilityModifier={(element, isVisible) => {
              element.style.opacity = isVisible ? "1" : "0";
            }}
            ringsData={reducedMotion || !selectedShape ? [] : [selectedShape]}
            ringLat="lat"
            ringLng="lng"
            ringColor={() => ["rgba(228, 181, 94, 0.72)", "rgba(228, 181, 94, 0)"]}
            ringMaxRadius={2.8}
            ringPropagationSpeed={1.1}
            ringRepeatPeriod={2200}
            enablePointerInteraction
            onGlobeReady={configureGlobe}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center" role="status">
            <div className="globe-prototype-loader" aria-hidden="true" />
            <span className="sr-only">正在建立 3D 地球和历史数据图层</span>
          </div>
        )}

        <ol className="sr-only" aria-label={`${year} 年${METRICS[metric].label}最高的国家和地区`}>
          {labels.slice(0, size.width < 640 ? 3 : 5).map((point) => (
            <li key={point.iso3}>
              {point.rank} {point.name} {formatMetricValue(metric, point.value)}
            </li>
          ))}
        </ol>

        {panelShape ? (
          <aside
            key={panelShape.country.iso3}
            className="globe-country-panel absolute right-4 top-[9.4rem] z-[3] w-[min(20rem,calc(100%-2rem))] rounded-2xl border border-primary/25 bg-card/92 p-4 backdrop-blur-xl md:right-6 md:top-[9.8rem]"
            aria-label={`${countryNameZh(panelShape.country)}数据资料`}
          >
            <div className="flex items-start justify-between gap-5">
              <div className="min-w-0">
                <p className="font-mono text-[9px] text-primary">
                  {panelShape.country.iso3} / 第 {rankByIso3.get(panelShape.country.iso3) ?? "-"} 位
                </p>
                <h2 className="mt-1 truncate text-xl font-semibold">
                  {countryNameZh(panelShape.country)}
                </h2>
              </div>
              <button
                type="button"
                aria-label="关闭国家资料"
                onClick={() => {
                  pauseTour();
                  flyHome();
                }}
                className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground transition-[background-color,color,transform] hover:bg-secondary hover:text-foreground active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            <div
              className="globe-media-tabs mt-4 grid grid-cols-3 gap-1 rounded-xl p-1"
              role="tablist"
              aria-label="国家真实影像"
            >
              {(
                [
                  { id: "photo", label: "照片", icon: Camera },
                  { id: "satellite", label: "卫星", icon: Satellite },
                  { id: "street", label: "街景", icon: MapPin },
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    id={`country-media-tab-${option.id}`}
                    type="button"
                    role="tab"
                    aria-selected={countryMediaMode === option.id}
                    aria-controls="country-media-view"
                    onClick={() => {
                      pauseTour();
                      setCountryMediaMode(option.id);
                    }}
                    className="globe-media-tab flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[9px] font-medium transition-[background-color,color,box-shadow,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Icon className="size-3" aria-hidden="true" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              id="country-media-view"
              role="tabpanel"
              aria-labelledby={`country-media-tab-${countryMediaMode}`}
            >
              {countryMediaMode === "photo" ? (
                countryMediaLoading ? (
                  <div
                    className="globe-country-media-skeleton mt-2 aspect-video overflow-hidden rounded-xl border border-border"
                    role="status"
                    aria-label="正在查找该国家的开放照片"
                  />
                ) : countryMedia &&
                  countryMedia.iso3 === panelShape.country.iso3 &&
                  !countryMediaImageError ? (
                  <figure className="globe-country-media mt-2 overflow-hidden rounded-xl border border-border">
                    <div className="relative aspect-video overflow-hidden">
                      <img
                        src={countryMedia.imageUrl}
                        alt={`${countryNameZh(panelShape.country)}开放照片：${countryMedia.title}`}
                        loading="eager"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="size-full object-cover"
                        onError={() => setCountryMediaImageError(true)}
                      />
                      <span
                        className="globe-country-media-shade pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      />
                    </div>
                    <figcaption className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0">
                        <span className="block truncate text-[9px] text-foreground">
                          {countryMedia.title}
                        </span>
                        <span className="mt-0.5 block truncate text-[8px] text-muted-foreground">
                          {countryMedia.creator}
                          {countryMedia.license ? ` / ${countryMedia.license}` : ""}
                        </span>
                      </span>
                      <a
                        href={countryMedia.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="查看开放照片来源"
                        className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-[background-color,color,transform] hover:bg-secondary hover:text-foreground active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    </figcaption>
                  </figure>
                ) : (
                  <div className="globe-country-media-empty mt-2 flex aspect-video flex-col items-center justify-center rounded-xl border px-5 text-center">
                    <Camera className="size-4 text-primary" aria-hidden="true" />
                    <p className="mt-2 text-[9px] text-foreground">暂无可用的开放照片</p>
                    <p className="mt-1 text-[8px] text-muted-foreground">
                      可继续查看卫星影像或公开街景
                    </p>
                  </div>
                )
              ) : countryMediaMode === "satellite" ? (
                satelliteImageError || !satelliteView ? (
                  <div className="globe-country-media-empty mt-2 flex aspect-video flex-col items-center justify-center rounded-xl border px-5 text-center">
                    <Satellite className="size-4 text-primary" aria-hidden="true" />
                    <p className="mt-2 text-[9px] text-foreground">卫星影像暂时不可用</p>
                    <a
                      href="https://worldview.earthdata.nasa.gov/"
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 text-[8px] text-primary underline-offset-2 hover:underline"
                    >
                      前往 NASA Worldview
                    </a>
                  </div>
                ) : (
                  <figure className="globe-country-media mt-2 overflow-hidden rounded-xl border border-border">
                    <div
                      className="relative aspect-video overflow-hidden"
                      role="img"
                      aria-label={`${countryNameZh(panelShape.country)} ${satelliteView.date} NASA 卫星影像`}
                    >
                      <div
                        className="globe-satellite-grid absolute left-1/2 top-1/2 grid grid-cols-3"
                        style={{
                          transform: `translate(${-satelliteView.focusX}px, ${-satelliteView.focusY}px)`,
                        }}
                        aria-hidden="true"
                      >
                        {satelliteView.tiles.map((tile) => (
                          <img
                            key={tile.key}
                            src={tile.url}
                            alt=""
                            width={SATELLITE_TILE_SIZE}
                            height={SATELLITE_TILE_SIZE}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => setSatelliteImageError(true)}
                          />
                        ))}
                      </div>
                      <span
                        className="globe-country-media-shade pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      />
                    </div>
                    <figcaption className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0">
                        <span className="block truncate text-[9px] text-foreground">
                          NASA Terra 真彩色卫星影像
                        </span>
                        <span className="mt-0.5 block truncate text-[8px] text-muted-foreground">
                          {satelliteView.date}
                          {year < 2000 ? " / 使用最早可用年份" : " / NASA GIBS"}
                        </span>
                      </span>
                      <a
                        href="https://worldview.earthdata.nasa.gov/"
                        target="_blank"
                        rel="noreferrer"
                        aria-label="在 NASA Worldview 查看卫星影像"
                        className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-[background-color,color,transform] hover:bg-secondary hover:text-foreground active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    </figcaption>
                  </figure>
                )
              ) : streetMediaStatus === "loading" || streetMediaStatus === "idle" ? (
                <div
                  className="globe-country-media-skeleton mt-2 aspect-video overflow-hidden rounded-xl border border-border"
                  role="status"
                  aria-label="正在查找首都附近的公开街景"
                />
              ) : streetMediaStatus === "ready" &&
                streetMedia &&
                streetMedia.iso3 === panelShape.country.iso3 ? (
                <figure className="globe-country-media mt-2 overflow-hidden rounded-xl border border-border">
                  <div className="relative aspect-video overflow-hidden">
                    <img
                      src={streetMedia.imageUrl}
                      alt={`${countryNameZh(panelShape.country)}首都附近的 KartaView 公开街景`}
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="size-full object-cover"
                      onError={() => setStreetMediaStatus("error")}
                    />
                    <span
                      className="globe-country-media-shade pointer-events-none absolute inset-0"
                      aria-hidden="true"
                    />
                  </div>
                  <figcaption className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-[9px] text-foreground">
                        {streetMedia.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[8px] text-muted-foreground">
                        KartaView 开放街景{streetMedia.date ? ` / ${streetMedia.date}` : ""}
                      </span>
                    </span>
                    <a
                      href={streetMedia.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="在 KartaView 查看街景来源"
                      className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-[background-color,color,transform] hover:bg-secondary hover:text-foreground active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  </figcaption>
                </figure>
              ) : (
                <div className="globe-country-media-empty mt-2 flex aspect-video flex-col items-center justify-center rounded-xl border px-5 text-center">
                  <MapPin className="size-4 text-primary" aria-hidden="true" />
                  <p className="mt-2 text-[9px] text-foreground">
                    {streetMediaStatus === "empty" ? "首都附近暂无公开街景" : "街景服务暂时不可用"}
                  </p>
                  <p className="mt-1 text-[8px] text-muted-foreground">
                    {streetMediaStatus === "empty"
                      ? "KartaView 的覆盖范围因国家而异"
                      : "可以切换到照片或卫星影像"}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4 flex h-12 items-end gap-1" aria-hidden="true">
              {selectedTrend.map((entry, index) => (
                <span
                  key={`${panelShape.country.iso3}-${metric}-${year}-${entry.year}`}
                  className="globe-trend-bar min-w-0 flex-1 rounded-t-sm"
                  style={
                    {
                      height: `${18 + entry.height * 82}%`,
                      backgroundColor: dataColor(entry.height),
                      "--bar-index": index,
                    } as CSSProperties
                  }
                />
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-1" role="tablist" aria-label="国家数据指标">
              {selectedValues.map(({ definition, value }) => (
                <button
                  key={definition.id}
                  type="button"
                  role="tab"
                  aria-selected={metric === definition.id}
                  onClick={() => {
                    pauseTour();
                    handleMetricChange(definition.id);
                  }}
                  className={cn(
                    "min-w-0 rounded-xl px-2 py-2 text-left transition-[background-color,color,transform] active:scale-[0.98]",
                    metric === definition.id
                      ? "bg-primary/12 text-foreground"
                      : "text-muted-foreground hover:bg-secondary/65 hover:text-foreground",
                  )}
                >
                  <span className="block text-[9px]">{definition.short}</span>
                  <span className="mt-1 block truncate font-mono text-[10px] tabular-nums">
                    {value == null ? "暂无" : formatMetricValue(definition.id, value)}
                  </span>
                </button>
              ))}
            </div>
          </aside>
        ) : null}

        <section
          className="globe-dashboard-grid absolute inset-x-4 bottom-4 z-[2] grid grid-cols-3 gap-2 md:inset-x-6 md:gap-3"
          aria-label="历史数据仪表盘"
        >
          <article className="globe-dashboard-card min-w-0 rounded-2xl border border-border bg-card/86 p-3 backdrop-blur-xl md:p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground">全球汇总</p>
                <p className="mt-1 truncate font-mono text-sm text-foreground tabular-nums">
                  {globalValue == null ? "暂无数据" : formatMetricValue(metric, globalValue)}
                </p>
              </div>
              <span className="font-mono text-[9px] text-primary">
                {percentChange(globalValue, globalPreviousValue) == null
                  ? "-"
                  : `${(percentChange(globalValue, globalPreviousValue) ?? 0) >= 0 ? "+" : ""}${(percentChange(globalValue, globalPreviousValue) ?? 0).toFixed(2)}%`}
              </span>
            </div>
            <div className="mt-3 flex h-10 items-end gap-1" aria-label="近十四年全球趋势">
              {globalTrend.map((entry, index) => (
                <span
                  key={`${metric}-${year}-${entry.year}`}
                  title={`${entry.year}: ${formatMetricValue(metric, entry.value)}`}
                  className="globe-trend-bar min-w-0 flex-1 rounded-t-sm"
                  style={
                    {
                      height: `${18 + entry.height * 82}%`,
                      backgroundColor: dataColor(entry.height),
                      "--bar-index": index,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
            <input
              id="globe-year"
              type="range"
              min={1900}
              max={2004}
              value={year}
              aria-label="选择年份"
              aria-valuetext={`${year} 年`}
              onPointerDown={() => {
                pauseTour();
                yearPointerActiveRef.current = true;
                dataTransitionModeRef.current = "scrub";
              }}
              onPointerUp={settleYearInput}
              onPointerCancel={settleYearInput}
              onKeyUp={settleYearInput}
              onBlur={settleYearInput}
              onInput={(event) => handleYearInput(Number(event.currentTarget.value))}
              className="globe-data-range mt-3 w-full accent-primary"
              style={
                {
                  "--globe-year-progress": `${((year - 1900) / (2004 - 1900)) * 100}%`,
                } as CSSProperties
              }
            />
          </article>

          <article className="globe-dashboard-card min-w-0 rounded-2xl border border-border bg-card/86 p-3 backdrop-blur-xl md:p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] text-muted-foreground">当前前七位</p>
              <p className="font-mono text-[9px] text-foreground">{METRICS[metric].short}</p>
            </div>
            <div className="mt-3 grid h-[5.35rem] grid-cols-7 items-end gap-1.5">
              {rankedPoints.slice(0, 7).map((point, index) => (
                <button
                  key={point.iso3}
                  type="button"
                  title={`${point.name}: ${formatMetricValue(metric, point.value)}`}
                  aria-label={`查看${point.name}`}
                  onClick={() => {
                    pauseTour();
                    flyToCountry(point);
                  }}
                  className="group flex h-full min-w-0 flex-col justify-end gap-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex flex-1 items-end justify-center">
                    <span
                      className="globe-rank-bar block w-full rounded-t-sm transition-[filter,transform] group-hover:brightness-125 group-active:scale-y-[0.96]"
                      style={
                        {
                          height: `${Math.max(12, point.ratio * 100)}%`,
                          backgroundColor: dataColor(point.ratio),
                          "--bar-index": index,
                        } as CSSProperties
                      }
                    />
                  </span>
                  <span className="w-full truncate text-center font-mono text-[8px] text-muted-foreground group-hover:text-foreground">
                    {point.iso3}
                  </span>
                </button>
              ))}
            </div>
          </article>

          <article className="globe-dashboard-card min-w-0 rounded-2xl border border-border bg-card/86 p-3 backdrop-blur-xl md:p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] text-muted-foreground">数值分布</p>
                <p className="mt-1 text-[11px] text-foreground">
                  {selectedPoint ? `${selectedPoint.name}的位置` : "全球中位数"}
                </p>
              </div>
              <span className="font-mono text-[9px] text-primary">{year}</span>
            </div>
            {distribution ? (
              <>
                <div className="relative mt-8 h-px bg-foreground/24" aria-hidden="true">
                  <span className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-foreground/50 bg-card" />
                  <span
                    className="globe-distribution-marker absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
                    style={{ left: `${Math.max(0, Math.min(100, distribution.focusPosition))}%` }}
                  />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[8px] text-muted-foreground tabular-nums">
                  <span className="truncate">
                    {formatMetricValue(metric, distribution.minimum)}
                  </span>
                  <span className="truncate text-center">
                    {formatMetricValue(metric, distribution.median)}
                  </span>
                  <span className="truncate text-right">
                    {formatMetricValue(metric, distribution.maximum)}
                  </span>
                </div>
              </>
            ) : null}
          </article>
        </section>

        <button
          type="button"
          onClick={tourRunning ? pauseTour : restartTour}
          className="globe-demo-control absolute bottom-[10.7rem] right-4 z-[3] inline-flex h-10 items-center gap-2 overflow-hidden rounded-xl border border-border bg-card/86 px-3 pb-3 pt-2 text-[10px] text-foreground backdrop-blur-xl transition-[background-color,transform] hover:bg-secondary active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:right-6"
          aria-label={tourRunning ? "暂停自动演示" : "重新播放自动演示"}
          title="按 R 重新播放"
        >
          {tourRunning ? (
            <Pause className="size-3.5" aria-hidden="true" />
          ) : (
            <Play className="size-3.5" aria-hidden="true" />
          )}
          <span>{tourRunning ? "暂停演示" : "播放演示"}</span>
          {!tourRunning ? (
            <RotateCcw className="size-3 text-muted-foreground" aria-hidden="true" />
          ) : null}
          <span
            key={tourRunId}
            className={cn("globe-tour-progress", tourRunning && "is-running")}
            aria-hidden="true"
          />
        </button>
      </section>
    </main>
  );
}
