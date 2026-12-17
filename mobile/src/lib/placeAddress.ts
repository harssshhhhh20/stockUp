import type { Coords } from "../state/useLocation";

const coordinatePair = /[-+]?\d{1,3}\.\d+\s*[,;]\s*[-+]?\d{1,3}\.\d+/;
const coordinateOnly = /^(?:map pin\s*·\s*)?[-+]?\d{1,3}(?:\.\d+)?\s*[,;]\s*[-+]?\d{1,3}(?:\.\d+)?$/i;

export function readableAddress(value?: string | null) {
  const text = value?.trim() ?? "";
  return !text || coordinatePair.test(text) || coordinateOnly.test(text)
    || /^(?:map pin|current location|address unavailable)$/i.test(text) ? "" : text;
}

export function samePoint(a: Coords | null, b: Coords | null) {
  return !!a && !!b && Math.abs(a.latitude - b.latitude) < 0.00001
    && Math.abs(((a.longitude - b.longitude + 540) % 360) - 180) < 0.00001;
}

export function formatShopDistance(distanceKm: number) {
  return distanceKm < 0.1 ? "Within 100 m" : `${distanceKm} km`;
}

export function distanceFrom(origin: Coords, destination: Coords) {
  const radians = Math.PI / 180;
  const deltaLat = (destination.latitude - origin.latitude) * radians;
  const deltaLon = (destination.longitude - origin.longitude) * radians;
  const haversine = Math.sin(deltaLat / 2) ** 2
    + Math.cos(origin.latitude * radians) * Math.cos(destination.latitude * radians) * Math.sin(deltaLon / 2) ** 2;
  const meters = 12_742_000 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, haversine))));
  if (meters < 100) return "Within 100 m of you";
  if (meters < 1000) return `About ${Math.round(meters / 50) * 50} m from you`;
  return `About ${new Intl.NumberFormat("en-IN", { maximumFractionDigits: meters < 100_000 ? 1 : 0 }).format(meters / 1000)} km from you`;
}
