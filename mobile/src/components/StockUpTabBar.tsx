import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { TabIcon } from "./TabIcon";
import { Text } from "./Text";
import { color, radius } from "../theme/tokens";

export function StockUpTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  function item(route: typeof state.routes[number], separate = false) {
    const options = descriptors[route.key].options;
    const selected = state.routes[state.index].key === route.key;
    const label = typeof options.tabBarLabel === "string" ? options.tabBarLabel : options.title ?? route.name;
    const tint = selected ? color.brand[700] : color.neutral.inkMuted;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
        accessibilityState={{ selected }}
        onPress={() => {
          const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!selected && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        }}
        onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
        style={({ pressed }) => [styles.item, separate && styles.profile, selected && styles.selected, pressed && styles.pressed]}
      >
        <TabIcon route={route.name} focused={selected} color={tint} />
        <Text numberOfLines={1} variant="caption" color={tint} style={styles.label}>{label}</Text>
      </Pressable>
    );
  }

  const profile = state.routes.find(route => route.name === "You");
  return (
    <View style={[styles.frame, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.bar}>
        <View style={styles.group}>{state.routes.filter(route => route !== profile).map(route => item(route))}</View>
        {profile && item(profile, true)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { backgroundColor: color.neutral.background, paddingTop: 6, paddingHorizontal: 10 },
  bar: { width: "100%", maxWidth: 580, alignSelf: "center", flexDirection: "row", gap: 8 },
  group: {
    flex: 1, flexDirection: "row", minWidth: 0, gap: 2, padding: 4,
    borderRadius: radius.pill, borderWidth: 1, borderColor: color.neutral.border,
    backgroundColor: color.neutral.surface, elevation: 3,
    shadowColor: color.brand[700], shadowOpacity: .13, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  item: { minHeight: 49, flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, paddingHorizontal: 2 },
  profile: { flexGrow: 0, flexShrink: 0, flexBasis: 56, width: 56, borderWidth: 1, borderColor: color.neutral.border, backgroundColor: color.neutral.surface },
  selected: { backgroundColor: color.brand[100] },
  pressed: { opacity: .7 },
  label: { fontSize: 10, lineHeight: 16, textTransform: "none", letterSpacing: 0 },
});
