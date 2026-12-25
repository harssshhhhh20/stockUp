import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useShoppingArea } from "../state/ShoppingArea";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, radius, spacing } from "../theme/tokens";
import { Text } from "./Text";

const glyphs = {
  arrow: "m9 6 6 6-6 6",
  back: "m14 6-6 6 6 6",
  close: "m6 6 12 12M18 6 6 18",
  plus: "M12 5v14M5 12h14",
  bookmark: "M6 4h12v16l-6-4-6 4V4Z",
  home: "m3 10 9-7 9 7M5 9v11h14V9m-9 11v-6h4v6",
  work: "M4 7h16v13H4V7Zm5 0V4h6v3M4 12h16",
  edit: "m4 16-1 5 5-1L21 7l-4-4L4 16Zm10-10 4 4",
  trash: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2",
  down: "m6 9 6 6 6-6",
  pin: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z",
  locate: "M12 2v3m0 14v3M2 12h3m14 0h3m-3 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  search: "M15.5 15.5 21 21M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  filter: "M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 4v4m5 2v4m-7 2v4",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1",
  map: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15",
  check: "m5 12 4 4L19 6",
  basket: "m4 9 2 11h12l2-11H4Zm4 0 4-6 4 6m-7 4 1 3m5-3-1 3",
  receipt: "M5 3h14v18l-3-2-4 2-4-2-3 2V3Zm4 5h6m-6 4h6",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-1v5m0-8h.01",
} as const;

export function CustomerIcon({ name, size = 20, tint = color.brand[500] }: {
  name: keyof typeof glyphs; size?: number; tint?: string;
}) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false} aria-hidden>
    <Path d={glyphs[name]} stroke={tint} fill="none" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

export function PickupSelector({ prominent = false, compact = false }: { prominent?: boolean; compact?: boolean }) {
  const { coords, loading, open } = useShoppingArea();
  const address = coords?.address?.trim();
  const locality = coords?.label?.trim() || address?.split(",")[0] || (coords ? "Saved pickup area" : "Choose pickup area");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Pickup area. ${locality}${address ? `. ${address}` : ""}`}
      onPress={open} style={({ pressed }) => [styles.location, prominent && styles.prominent, compact && styles.compact,
        pressed && styles.pressed]}>
      <View style={styles.pin}><CustomerIcon name="pin" /></View>
      <View style={styles.grow}>
        {prominent && !compact && <Text variant="caption" color={color.neutral.inkFaint}>Pickup area</Text>}
        <Text variant="bodySm" weight="bold" numberOfLines={1}>{locality}</Text>
        {(loading && !coords || address && address !== locality) &&
          <Text variant="bodySm" color={prominent ? color.neutral.inkFaint : color.neutral.inkMuted} numberOfLines={1}>
            {loading && !coords ? "Finding your area…" : address}
          </Text>}
      </View>
      <CustomerIcon name="down" size={16} />
    </Pressable>
  );
}

export function DiscoverySkeleton({ label, count = 3 }: { label: string; count?: number }) {
  const motion = useMotionEnabled();
  const phase = useRef(new Animated.Value(0.65)).current;
  useEffect(() => {
    if (!motion) return;
    const loop = Animated.loop(Animated.sequence([1, 0.65].map(toValue =>
      Animated.timing(phase, { toValue, duration: 800, useNativeDriver: motionTokens.native, isInteraction: false }))));
    loop.start();
    return () => { loop.stop(); phase.setValue(0.65); };
  }, [motion, phase]);
  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}
      style={[styles.placeholders, { opacity: phase }]}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.placeholder}>
          <View style={styles.block} />
          <View style={styles.grow}><View style={styles.long} /><View style={styles.short} /></View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  location: {
    minHeight: 54, borderWidth: 1, borderColor: color.neutral.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs, flexDirection: "row",
    alignItems: "center", gap: spacing.xs, backgroundColor: color.neutral.surface,
  },
  prominent: { backgroundColor: color.brand[100], borderColor: color.brand[100], paddingVertical: spacing.xs },
  compact: { minHeight: 48, paddingVertical: spacing.xxs },
  pin: {
    width: 34, height: 34, borderRadius: radius.sm, backgroundColor: color.brand[100],
    alignItems: "center", justifyContent: "center",
  },
  grow: { flex: 1, minWidth: 0 },
  pressed: { backgroundColor: color.brand[100] },
  placeholders: { gap: spacing.xs },
  placeholder: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 62, paddingHorizontal: spacing.xs },
  block: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: color.neutral.surfaceMuted },
  long: { width: "52%", height: 10, borderRadius: radius.pill, backgroundColor: color.neutral.surfaceMuted },
  short: { width: "32%", height: 8, borderRadius: radius.pill, backgroundColor: color.neutral.surfaceMuted, marginTop: spacing.xs },
});
