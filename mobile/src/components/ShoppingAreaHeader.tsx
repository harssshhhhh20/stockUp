import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, radius, spacing } from "../theme/tokens";
import { BrandLogo } from "./BrandLogo";
import { TabIcon } from "./TabIcon";

export function ShoppingAreaHeader({ onUpdates, shortcut }: {
  onUpdates: () => void;
  shortcut?: { label: string; icon: React.ReactNode; onPress: () => void };
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.shell, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <View style={styles.brand}><BrandLogo launchTarget size={36} variant="lockup" /></View>
        <View style={styles.actions}>
          {shortcut && <Pressable accessibilityRole="button" accessibilityLabel={shortcut.label}
            onPress={shortcut.onPress} style={({ pressed }) => [styles.action, styles.shortcut, pressed && styles.pressed]}>
            {shortcut.icon}
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel="Updates" onPress={onUpdates}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
            <TabIcon route="Updates" focused={false} color={color.brand[500]} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flexShrink: 0, backgroundColor: color.neutral.background, paddingHorizontal: spacing.md },
  row: { width: "100%", maxWidth: 1028, alignSelf: "center", flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.xxs },
  action: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  shortcut: { borderWidth: 1, borderColor: color.neutral.border },
  pressed: { opacity: 0.72, backgroundColor: color.brand[100] },
});
