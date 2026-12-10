import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useShoppingArea } from "../state/ShoppingArea";
import { Text } from "./Text";
import { color, spacing } from "../theme/tokens";
import { contentWidth } from "../theme/layoutStyles";

export function ShoppingAreaHeader() {
  const { coords, open, loading } = useShoppingArea();
  const insets = useSafeAreaInsets();
  const address = coords?.address ?? (loading ? "Loading your area…" : "Choose your location");
  return (
    <View style={[styles.shell, { paddingTop: insets.top }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Finding shops near. ${coords?.label ?? ""} ${address}. Change location`}
        onPress={open} style={({ pressed }) => [contentWidth.column, styles.row, pressed && styles.pressed]}>
        <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width={28} height={28} viewBox="0 0 24 24">
            <Path d="M12 21s-7-7-7-12a7 7 0 1 1 14 0c0 5-7 12-7 12Z" fill={color.brand[700]} />
            <Path d="M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" fill="white" />
          </Svg>
        </View>
        <View style={styles.address}>
          <Text variant="caption" color={color.brand[700]}>Finding shops near</Text>
          {coords?.label ? <>
            <Text variant="h2" numberOfLines={1}>{coords.label}</Text>
            <Text variant="bodySm" numberOfLines={2} color={color.neutral.inkMuted}>{address}</Text>
          </> : <Text variant="h3" numberOfLines={2}>{address}</Text>}
        </View>
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Path d="m3 6 6 6 6-6" stroke={color.brand[700]} strokeWidth={2} fill="none" />
        </Svg>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { backgroundColor: color.brand[50], borderBottomWidth: 1, borderColor: color.brand[100] },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: spacing.lg, paddingVertical: 12 },
  icon: { backgroundColor: color.brand[100], width: 46, height: 46, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  address: { flex: 1, minWidth: 0 },
  pressed: { opacity: .7 },
});
