import { geoDistance } from "d3-geo";

export type GlobeView = {
  lat: number;
  lng: number;
  altitude: number;
};

export type SpatialPoint = {
  iso3: string;
  lat: number;
  lng: number;
};

export type CameraFlightStep = {
  phase: "lifting" | "travelling" | "settling";
  view: GlobeView;
  duration: number;
};

export const HOME_GLOBE_VIEW: GlobeView = {
  lat: 17,
  lng: 104,
  altitude: 1.35,
};

export function buildCameraFlight(
  current: GlobeView,
  target: GlobeView,
  compact = false,
): CameraFlightStep[] {
  const liftAltitude = Math.max(current.altitude, compact ? 1.65 : 1.82);
  const travelAltitude = Math.max(target.altitude + (compact ? 0.13 : 0.22), liftAltitude - 0.08);

  return [
    {
      phase: "lifting",
      view: { ...current, altitude: liftAltitude },
      duration: compact ? 120 : 180,
    },
    {
      phase: "travelling",
      view: { lat: target.lat, lng: target.lng, altitude: travelAltitude },
      duration: compact ? 360 : 560,
    },
    {
      phase: "settling",
      view: target,
      duration: compact ? 180 : 260,
    },
  ];
}

export function buildSpatialWaveBands<T extends SpatialPoint>(
  points: readonly T[],
  origin: Pick<GlobeView, "lat" | "lng">,
  requestedBandCount = 7,
): string[][] {
  if (!points.length) return [];

  const ranked = points
    .map((point) => ({
      iso3: point.iso3,
      distance: geoDistance([origin.lng, origin.lat], [point.lng, point.lat]),
    }))
    .sort((a, b) => a.distance - b.distance || a.iso3.localeCompare(b.iso3));

  const bandCount = Math.max(1, Math.min(requestedBandCount, ranked.length));
  const maximumDistance = ranked[ranked.length - 1]?.distance ?? 0;
  const minimumDistance = ranked[0]?.distance ?? 0;
  const distanceSpan = maximumDistance - minimumDistance;
  const bands = Array.from({ length: bandCount }, () => [] as string[]);

  ranked.forEach(({ iso3, distance }, index) => {
    const normalizedDistance = distanceSpan > 0 ? (distance - minimumDistance) / distanceSpan : 0;
    const distanceBand = Math.min(bandCount - 1, Math.floor(normalizedDistance * bandCount));
    const evenBand = Math.min(bandCount - 1, Math.floor((index / ranked.length) * bandCount));
    bands[Math.max(distanceBand, evenBand)]?.push(iso3);
  });

  return bands.filter((band) => band.length > 0);
}
