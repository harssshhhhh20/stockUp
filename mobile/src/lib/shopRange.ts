export const DEFAULT_SHOP_RANGE_METERS = 500;
export const MAX_SHOP_RANGE_METERS = 50_000;

export function isShopRangeMeters(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_SHOP_RANGE_METERS;
}

export function shopRangeLabel(meters: number) {
  return meters === 1000 ? "1 km" : `${meters} m`;
}
