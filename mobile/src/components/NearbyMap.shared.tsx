import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { NearbyStore } from "../api/types";
import type { Coords } from "../state/useLocation";
import { color, radius } from "../theme/tokens";
import { motionTokens } from "../theme/motion";
import { Text } from "./Text";

export type ShopPinPoint = { x: number; y: number };
export type ShopPinOrigin = () => Promise<ShopPinPoint | null>;
export const shopPinSize = 34;
export const shopPinShape = "M17 33C13 28 4 21 4 14a13 13 0 1 1 26 0c0 7-9 14-13 19Z";
export const shopPinPath = "M4 10 6 5h12l2 5M4 10h16v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0v-2Zm2 5v5h12v-5m-7 5v-4h3v4";

export function measureShopPin(view: React.ComponentRef<typeof View> | null): Promise<ShopPinPoint | null> {
  if (!view) return Promise.resolve(null);
  return new Promise(resolve => {
    view.measureInWindow((x, y, width, height) => {
      resolve(width > 0 && height > 0 ? { x: x + width / 2, y: y + height / 2 } : null);
    });
  });
}

export type MapProps = {
  coords: Coords | null;
  deviceCoords?: Coords | null;
  center?: Coords | null;
  stores: NearbyStore[];
  rangeMeters: number;
  height?: ViewStyle["height"];
  selectedStoreId?: string;
  onShopPress: (store: NearbyStore, origin?: ShopPinOrigin) => void;
};

export const hasShopCoordinates = (store: NearbyStore): store is NearbyStore & Coords =>
  typeof store.latitude === "number" && typeof store.longitude === "number";

export const deviceTint = color.status.info.strong;
export const areaTint = color.brand[700];
const rangeFillOpacity = 0.16;
export const rangeCircle = {
  stroke: color.neutral.borderStrong,
  fill: `${color.brand[300]}29`,
  fillColor: color.brand[300],
  fillOpacity: rangeFillOpacity,
  strokeWidth: 2,
};

export function usePickupRadiusMotion(meters: number, motion: boolean, onUpdate: (meters: number) => void) {
  const value = useRef(new Animated.Value(meters)).current;
  const listener = useRef(onUpdate);
  listener.current = onUpdate;
  useEffect(() => {
    const subscription = value.addListener(({ value: radius }) => listener.current(radius));
    return () => value.removeListener(subscription);
  }, [value]);
  useEffect(() => {
    if (!motion) { value.setValue(meters); return; }
    const animation = Animated.timing(value, { toValue: meters, duration: motionTokens.radiusChange,
      easing: motionTokens.ease, useNativeDriver: false, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [value, meters, motion]);
}

export function ShopPin({ paused, selected }: { paused?: boolean; selected?: boolean }) {
  return <View style={mapStyles.shopPin}>
    <Svg width={shopPinSize} height={shopPinSize} viewBox="0 0 34 34">
      <Path d={shopPinShape} fill={selected ? deviceTint : paused ? color.neutral.inkMuted : areaTint}
        stroke="white" strokeWidth={1.2} />
      <Path d={shopPinPath} transform="translate(7.7 5) scale(.78)" fill="none" stroke="white" strokeWidth={1.65} strokeLinejoin="round" />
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

export function MapPlaceholder({ height }: { height?: ViewStyle["height"] }) {
  return <View style={[mapStyles.wrap, mapStyles.placeholder, height == null ? null : { height }]}>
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
  shopPin: { width: shopPinSize, height: shopPinSize },
  pin: { width: shopPinSize, height: shopPinSize, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "white" },
  deviceRing: { width: 45, height: 45, borderRadius: 23, borderWidth: 3, borderColor: deviceTint, backgroundColor: "rgba(255,255,255,0.72)" },
});
