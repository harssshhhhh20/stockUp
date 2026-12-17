import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { NearbyStore } from "../api/types";
import type { Coords } from "../state/useLocation";
import { color, radius } from "../theme/tokens";
import { Text } from "./Text";

export type MapProps = {
  coords: Coords | null;
  deviceCoords?: Coords | null;
  center?: Coords | null;
  stores: NearbyStore[];
  rangeMeters: number;
  onShopPress: (store: NearbyStore) => void;
};

export const hasShopCoordinates = (store: NearbyStore): store is NearbyStore & Coords =>
  typeof store.latitude === "number" && typeof store.longitude === "number";

export const deviceTint = color.status.info.strong;
export const areaTint = color.brand[700];
const rangeFillOpacity = 0.08;
export const rangeCircle = {
  stroke: color.status.info.base,
  fill: `rgba(59, 110, 165, ${rangeFillOpacity})`,
  fillOpacity: rangeFillOpacity,
  strokeWidth: 2,
};

export function ShopPin({ paused }: { paused?: boolean }) {
  return <View style={[mapStyles.pin, { backgroundColor: paused ? color.neutral.inkMuted : areaTint }]}>
    <Svg width={19} height={19} viewBox="0 0 24 24">
      <Path d="M4 10 6 5h12l2 5M4 10h16v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0v-2Zm2 5v5h12v-5m-7 5v-4h3v4"
        fill="none" stroke="white" strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  </View>;
}

export function PlaceDot({ current, sharedWithShop = false }: { current: boolean; sharedWithShop?: boolean }) {
  if (sharedWithShop) return <View style={mapStyles.deviceRing} />;
  return <View style={[mapStyles.pin, { backgroundColor: current ? deviceTint : color.marigold[400] }]}>
    <Svg width={20} height={20} viewBox="0 0 24 24">
      {current ? <>
        <Circle cx={12} cy={12} r={7} stroke="white" strokeWidth={1.7} fill="none" />
        <Circle cx={12} cy={12} r={3} fill="white" />
      </> : <Path d="M12 21S6 15 6 10a6 6 0 1 1 12 0c0 5-6 11-6 11Zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" fill={areaTint} />}
    </Svg>
  </View>;
}

export function MapPlaceholder() {
  return <View style={[mapStyles.wrap, mapStyles.placeholder]}>
    <Text variant="bodySm" color={color.neutral.inkMuted}>Choose an area to see nearby shops on the map.</Text>
  </View>;
}

export function sameSpot(area: Coords, device?: Coords | null) {
  return !!device && Math.abs(area.latitude - device.latitude) < .00015 &&
    Math.abs(area.longitude - device.longitude) < .00015;
}

export const mapStyles = StyleSheet.create({
  wrap: { height: 285, overflow: "hidden", backgroundColor: color.brand[50] },
  placeholder: { alignItems: "center", justifyContent: "center", padding: 16 },
  pin: { width: 31, height: 31, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "white" },
  deviceRing: { width: 45, height: 45, borderRadius: 23, borderWidth: 3, borderColor: deviceTint, backgroundColor: "rgba(255,255,255,0.72)" },
});
