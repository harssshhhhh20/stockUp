import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, radius, spacing } from "../theme/tokens";
import { AnimatedQuantity } from "./AnimatedQuantity";
import { ShopRangePicker } from "./ShopRangePicker";
import { Text } from "./Text";

export function PickupRadiusSheet({ meters, onChange, count, loading }: {
  meters: number;
  onChange: (value: number) => void;
  count?: number;
  loading: boolean;
}) {
  return <View style={styles.sheet}>
    <View style={styles.heading}>
      <Text variant="h3" accessibilityRole="header">Pickup radius</Text>
      <NearbyShopCount count={count} loading={loading} />
    </View>
    <ShopRangePicker meters={meters} onChange={onChange} showCustomValue={false} customInSheet />
  </View>;
}

function NearbyShopCount({ count, loading }: { count?: number; loading: boolean }) {
  const motion = useMotionEnabled();
  const [lastCount, setLastCount] = useState(count);
  const progress = useRef(new Animated.Value(loading ? 0 : 1)).current;
  useEffect(() => {
    if (count !== undefined) setLastCount(count);
  }, [count]);
  useEffect(() => {
    const toValue = loading ? 0 : 1;
    if (!motion) { progress.setValue(toValue); return; }
    const crossfade = Animated.timing(progress, {
      toValue, duration: motionTokens.count, easing: motionTokens.ease,
      useNativeDriver: motionTokens.native, isInteraction: false,
    });
    crossfade.start();
    return () => crossfade.stop();
  }, [loading, motion, progress]);

  if (!loading && count === undefined) return null;
  const number = count ?? lastCount;
  const suffix = number === 1 ? "shop nearby" : "shops nearby";
  const announcement = loading ? "Finding nearby shops" : number ? `${number} ${suffix}` : "No shops found";
  return <View accessibilityRole="text" accessibilityLabel={announcement} accessibilityLiveRegion="polite"
    accessibilityState={{ busy: loading }} testID="nearby-shop-count" style={styles.count}>
    <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
      style={[styles.countLine, { opacity: progress }]}>
      {number ? <>
        <AnimatedQuantity value={number} size="bodySm" />
        <Text variant="bodySm" color={color.neutral.inkFaint}>{suffix}</Text>
      </> : <Text variant="bodySm" color={color.neutral.inkFaint}>{number === 0 ? "No shops found" : "Finding nearby shops"}</Text>}
    </Animated.View>
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
      style={[styles.skeletonLayer, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
      <View style={styles.skeleton} />
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: color.neutral.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    borderTopWidth: 1, borderColor: color.neutral.border, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, gap: spacing.xxs },
  heading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.xxs },
  count: { minHeight: 22, justifyContent: "center", alignItems: "flex-end" },
  countLine: { flexDirection: "row", alignItems: "center", gap: spacing.xxs },
  skeletonLayer: { ...StyleSheet.absoluteFill, justifyContent: "center", alignItems: "flex-end" },
  skeleton: { borderRadius: radius.pill, backgroundColor: color.brand[100], height: 10, width: "83%" },
});
