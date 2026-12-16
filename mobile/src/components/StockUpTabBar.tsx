import React, { useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { TabIcon } from "./TabIcon";
import { color, font, frost, radius, spacing } from "../theme/tokens";
import { useMotionEnabled } from "../theme/motion";

const markerInset = 4;

export function StockUpTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const customer = state.routes.some(route => route.name === "Home");
  const routes = customer ? state.routes.filter(route => route.name !== "Updates") : state.routes;
  const activeKey = state.routes[state.index]?.key;
  const activeIndex = routes.findIndex(route => route.key === activeKey);
  const [barWidth, setBarWidth] = useState(0);
  const slotWidth = barWidth / routes.length;
  const markerOffset = useRef(new Animated.Value(0)).current;
  const previous = useRef({ slotWidth: 0, activeIndex: -1 });
  const motion = useMotionEnabled();

  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = { slotWidth, activeIndex };
    if (!slotWidth || activeIndex < 0) return;
    const target = activeIndex * slotWidth;
    if (!motion || last.slotWidth !== slotWidth || last.activeIndex < 0) {
      markerOffset.setValue(target);
      return;
    }
    const slide = Animated.timing(markerOffset, {
      toValue: target,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    slide.start();
    return () => slide.stop();
  }, [activeIndex, markerOffset, motion, slotWidth]);

  return (
    <View style={[
      styles.frame,
      {
        paddingLeft: insets.left + spacing.sm,
        paddingRight: insets.right + spacing.sm,
        paddingBottom: Math.max(spacing.xs, insets.bottom),
      },
    ]}>
      <View accessibilityRole="tablist" accessibilityLabel={customer ? "Shopping navigation" : "Shop navigation"}
        onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
        style={styles.dock}>
        {activeIndex >= 0 && slotWidth > 0 && (
          <Animated.View pointerEvents="none" testID="stockup-tab-indicator"
            style={[styles.marker, { width: slotWidth - markerInset * 2, transform: [{ translateX: markerOffset }] }]}>
            <View style={styles.tick} />
          </Animated.View>
        )}
        {routes.map(route => {
          const { options } = descriptors[route.key];
          const selected = activeKey === route.key;
          const label = route.name === "You" ? "Account"
            : typeof options.tabBarLabel === "string" ? options.tabBarLabel : route.name;
          return (
            <Pressable key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              accessibilityState={{ selected }}
              aria-selected={selected}
              testID={options.tabBarButtonTestID}
              onPress={() => {
                const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!selected && !event.defaultPrevented) navigation.navigate(route.name, route.params);
              }}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
              {selected && slotWidth === 0 && (
                <View pointerEvents="none" style={[styles.marker, styles.initialMarker]}>
                  <View style={styles.tick} />
                </View>
              )}
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <TabIcon route={route.name} focused={selected} color={selected ? color.marigold[400] : color.brand[100]} />
              </View>
              <Text style={[styles.label, selected && styles.activeLabel]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { paddingTop: spacing.xxs },
  dock: {
    width: "100%", maxWidth: 480, alignSelf: "center", flexDirection: "row",
    backgroundColor: frost.dock, borderRadius: radius.lg,
    paddingVertical: markerInset,
  },
  marker: {
    position: "absolute", left: markerInset, top: markerInset, bottom: markerInset,
    borderRadius: radius.md, backgroundColor: frost.selection,
    alignItems: "center", justifyContent: "flex-end", paddingBottom: 3,
  },
  initialMarker: { right: markerInset, top: 0, bottom: 0 },
  tick: { width: 14, height: 2, borderRadius: 1, backgroundColor: color.marigold[400] },
  item: {
    flex: 1, minWidth: 0, minHeight: 57, alignItems: "center",
    justifyContent: "center", gap: 3, paddingTop: 5, paddingBottom: 9, paddingHorizontal: 2,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.75 },
  label: { fontFamily: font.body.semibold, color: color.brand[100], fontSize: 11, textAlign: "center" },
  activeLabel: { fontFamily: font.body.bold, color: color.marigold[400] },
});
