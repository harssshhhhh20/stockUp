import React from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useShoppingArea } from "../state/ShoppingArea";
import { homeColor as color, homeFont as font } from "../theme/customerHome";
import { frost } from "../theme/tokens";
import { useOpaqueMaterials } from "../theme/materials";
import { Logo } from "./Logo";
import { TabIcon } from "./TabIcon";

export function ShoppingAreaHeader({ onUpdates }: { onUpdates: () => void }) {
  const { coords, open, loading } = useShoppingArea();
  const insets = useSafeAreaInsets();
  const opaque = useOpaqueMaterials();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 360;
  const stacked = fontScale >= 1.35;
  const address = coords?.address || (coords ? "Address unavailable" : loading ? "Loading area…" : "Choose an area");
  const street = coords?.address?.split(",")[0].trim();
  const summary = [coords?.label, street].filter(Boolean).join(" · ") || address;
  const updates = (
    <Pressable accessibilityRole="button" accessibilityLabel="Updates" onPress={onUpdates}
      style={({ pressed }) => [styles.updates, pressed && styles.pressed]}>
      <TabIcon route="Updates" focused={false} color={color.plum} />
    </Pressable>
  );
  return (
    <View style={[styles.shell, { paddingTop: insets.top }]}>
      <View style={[styles.row, { backgroundColor: opaque ? color.white : frost.chrome },
        compact && styles.compactRow, stacked && styles.stacked]}>
        <View style={styles.brand}>
          <Logo size={compact ? 28 : 32} />
          <Text numberOfLines={1} style={[styles.brandText, compact && styles.compactBrandText]}>StockUp</Text>
        </View>
        {stacked && updates}
        <Pressable accessibilityRole="button" accessibilityLabel={`Pickup area. ${coords?.label ? `${coords.label}. ` : ""}${address}`}
          onPress={open} style={({ pressed }) => [styles.area, stacked && styles.stackedArea, pressed && styles.pressed]}>
          <View style={styles.address}>
            <Text style={styles.label}>Pickup area</Text>
            <Text numberOfLines={2} style={styles.name}>{summary}</Text>
          </View>
          <Svg width={16} height={16} viewBox="0 0 18 18" accessible={false}>
            <Path d="m4 7 5 5 5-5" stroke={color.plum} strokeWidth={1.7} fill="none" />
          </Svg>
        </Pressable>
        {!stacked && updates}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flexShrink: 0, paddingHorizontal: 14, paddingBottom: 8 },
  row: { width: "100%", maxWidth: 1156, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: frost.edge },
  compactRow: { paddingHorizontal: 7, gap: 5 },
  stacked: { flexWrap: "wrap", justifyContent: "space-between", rowGap: 4 },
  brand: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 0 },
  brandText: { color: color.ink, fontFamily: font.display, fontSize: 19, letterSpacing: -.4 },
  compactBrandText: { fontSize: 17 },
  area: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, borderLeftWidth: 1, borderLeftColor: color.divider },
  stackedArea: { flexBasis: "100%", borderLeftWidth: 0, borderTopWidth: 1, borderColor: color.divider },
  address: { flex: 1, minWidth: 0 },
  label: { color: color.muted, fontFamily: font.body, fontSize: 12 },
  name: { color: color.ink, fontFamily: font.emphasis, fontSize: 13 },
  updates: { width: 48, height: 48, borderRadius: 8, borderWidth: 1, borderColor: color.divider, alignItems: "center", justifyContent: "center" },
  pressed: { backgroundColor: color.sage },
});
