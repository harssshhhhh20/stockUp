import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { TabIcon } from "./TabIcon";
import { color, font } from "../theme/tokens";

export function StockUpTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const customer = state.routes.some(route => route.name === "Home");
  const routes = customer ? state.routes.filter(route => route.name !== "Updates") : state.routes;

  return <View style={[styles.frame, { paddingBottom: insets.bottom }]}>
    <View accessibilityRole="tablist" style={styles.bar}>
      {routes.map(route => {
        const { options } = descriptors[route.key];
        const selected = state.routes[state.index].key === route.key;
        const label = route.name === "You" ? "Account" : typeof options.tabBarLabel === "string" ? options.tabBarLabel : route.name;
        const tint = selected ? color.brand[500] : color.neutral.inkMuted;
        return <Pressable
          key={route.key}
          accessibilityRole="tab"
          accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
          accessibilityState={{ selected }}
          aria-selected={selected}
          onPress={() => {
            const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!selected && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          }}
          onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
          style={({ pressed }) => [styles.item, selected && styles.selected, pressed && styles.pressed]}
        >
          <TabIcon route={route.name} focused={selected} color={tint} />
          <Text style={[styles.label, { color: tint }]}>{label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  frame: { backgroundColor: color.neutral.surface, borderTopWidth: 1, borderTopColor: color.neutral.border },
  bar: { width: "100%", maxWidth: 640, alignSelf: "center", flexDirection: "row" },
  item: { flex: 1, minWidth: 0, minHeight: 54, borderTopWidth: 3, borderTopColor: "transparent", alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: 4, paddingHorizontal: 2 },
  selected: { borderTopColor: color.brand[500] },
  pressed: { backgroundColor: color.brand[100] },
  label: { fontFamily: font.body.bold, fontSize: 11, textAlign: "center" },
});
