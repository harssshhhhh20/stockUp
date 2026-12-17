export const DEFAULT_SHOP_RANGE_METERS = 500;
export const MAX_SHOP_RANGE_METERS = 50_000;

export function shopRangeLabel(meters: number) {
  return meters === 1000 ? "1 km" : `${meters} m`;
}
