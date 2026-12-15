import assert from "node:assert/strict";
import test from "node:test";
import {
  HOME_GLOBE_VIEW,
  buildCameraFlight,
  buildSpatialWaveBands,
} from "../src/components/prototype/globeMotion.ts";

test("camera flight lifts, travels above the target, and settles exactly", () => {
  const current = { lat: 10, lng: 20, altitude: 1.2 };
  const target = { lat: 40, lng: -70, altitude: 1.5 };
  const steps = buildCameraFlight(current, target);

  assert.deepEqual(
    steps.map((step) => step.phase),
    ["lifting", "travelling", "settling"],
  );
  assert.equal(steps[0]?.view.lat, current.lat);
  assert.ok((steps[1]?.view.altitude ?? 0) > target.altitude);
  assert.deepEqual(steps[2]?.view, target);
});

test("compact camera flight keeps the same route with shorter durations", () => {
  const desktop = buildCameraFlight(HOME_GLOBE_VIEW, { lat: 1, lng: 2, altitude: 1.5 });
  const compact = buildCameraFlight(HOME_GLOBE_VIEW, { lat: 1, lng: 2, altitude: 1.5 }, true);

  assert.equal(compact.length, desktop.length);
  assert.ok(
    compact.reduce((sum, step) => sum + step.duration, 0) <
      desktop.reduce((sum, step) => sum + step.duration, 0),
  );
});

test("spatial wave bands include each country once and start near the origin", () => {
  const points = [
    { iso3: "AAA", lat: 0, lng: 0 },
    { iso3: "BBB", lat: 5, lng: 5 },
    { iso3: "CCC", lat: 35, lng: 80 },
    { iso3: "DDD", lat: -40, lng: -120 },
  ];
  const bands = buildSpatialWaveBands(points, { lat: 0, lng: 0 }, 3);
  const flattened = bands.flat();

  assert.equal(bands[0]?.[0], "AAA");
  assert.deepEqual([...flattened].sort(), points.map((point) => point.iso3).sort());
  assert.equal(new Set(flattened).size, points.length);
});
