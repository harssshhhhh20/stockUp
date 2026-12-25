import React, { useLayoutEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { TabIcon } from "./TabIcon";
import { color, font, frost, radius, spacing } from "../theme/tokens";
import { selectionFeedback } from "../lib/interactionFeedback";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { useOpaqueMaterials } from "../theme/materials";

const markerInset = 4;

export function StockUpTabBar({ state, descriptors, navigation, insets, sidebar }: BottomTabBarProps & { sidebar: boolean }) {
  const customer = state.routes.some(route => route.name === "Home");
  const routes = customer ? state.routes.filter(route => route.name !== "Updates") : state.routes;
  const activeKey = state.routes[state.index]?.key;
  const activeIndex = routes.findIndex(route => route.key === activeKey);
  const [barWidth, setBarWidth] = useState(0);
  const slotWidth = sidebar ? 0 : barWidth / routes.length;
  const markerOffset = useRef(new Animated.Value(0)).current;
  const previous = useRef({ slotWidth: 0, activeIndex: -1 });
  const motion = useMotionEnabled();
  const opaque = useOpaqueMaterials();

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
      duration: motionTokens.selection,
      easing: motionTokens.ease,
      useNativeDriver: motionTokens.native,
    });
    slide.start();
    return () => slide.stop();
  }, [activeIndex, markerOffset, motion, slotWidth]);

  return (
    <View style={[
      sidebar ? styles.sidebarFrame : styles.frame,
      sidebar ? { paddingTop: insets.top + spacing.md } : {
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingBottom: Math.max(spacing.xs, insets.bottom),
      },
    ]}>
      <View accessibilityRole="tablist" accessibilityLabel={customer ? "Shopping navigation" : "Shop navigation"}
        onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
        style={[styles.dock, sidebar && styles.sidebar,
          { backgroundColor: opaque || sidebar ? color.neutral.surface : frost.chrome }]}>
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
                if (!selected && !event.defaultPrevented) {
                  selectionFeedback();
                  navigation.navigate(route.name, route.params);
                }
              }}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              style={({ pressed }) => [styles.item, sidebar && styles.sidebarItem,
                sidebar && selected && styles.selectedSidebarItem, pressed && styles.pressed]}>
              {selected && slotWidth === 0 && !sidebar && (
                <View pointerEvents="none" style={[styles.marker, styles.initialMarker]}>
                  <View style={styles.tick} />
                </View>
              )}
              <DockIcon route={route.name} selected={selected} motion={motion} />
              <Text style={[styles.label, sidebar && styles.sidebarLabel, selected && styles.activeLabel]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DockIcon({ route, selected, motion }: { route: string; selected: boolean; motion: boolean }) {
  const scale = useRef(new Animated.Value(1)).current;
  useLayoutEffect(() => {
    if (!selected || !motion) { scale.setValue(1); return; }
    scale.setValue(0.96);
    const settle = Animated.spring(scale, { toValue: 1, ...motionTokens.spring, useNativeDriver: motionTokens.native, isInteraction: false });
    settle.start();
    return () => settle.stop();
  }, [motion, scale, selected]);
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ transform: [{ scale }] }}>
    <TabIcon route={route} focused={selected} color={selected ? color.brand[500] : color.neutral.inkMuted} />
  </Animated.View>;
}

const styles = StyleSheet.create({
  frame: { backgroundColor: color.neutral.surface, borderTopWidth: StyleSheet.hairlineWidth, borderColor: frost.edge },
  sidebarFrame: { width: 164, paddingHorizontal: spacing.xs, borderRightWidth: 1,
    borderRightColor: color.neutral.border, backgroundColor: color.neutral.surface },
  dock: {
    width: "100%", maxWidth: 480, alignSelf: "center", flexDirection: "row",
    borderRadius: 0,
    paddingVertical: markerInset,
  },
  sidebar: { flexDirection: "column", gap: spacing.xxs, borderWidth: 0 },
  marker: {
    position: "absolute", left: markerInset, top: 6, bottom: 6,
    borderRadius: radius.md, backgroundColor: frost.selection,
    alignItems: "center", justifyContent: "flex-end", paddingBottom: 2,
  },
  initialMarker: { right: markerInset, top: 0, bottom: 0 },
  tick: { width: 19, height: 2, borderRadius: 1, backgroundColor: color.brand[600] },
  item: {
    flex: 1, minWidth: 0, minHeight: 57, alignItems: "center",
    justifyContent: "center", gap: 3, paddingTop: 5, paddingBottom: 9, paddingHorizontal: 2,
    borderRadius: radius.md,
  },
  sidebarItem: { flex: 0, flexDirection: "row", justifyContent: "flex-start", minHeight: 52,
    gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  selectedSidebarItem: { backgroundColor: frost.selection },
  pressed: { opacity: 0.75 },
  label: { fontFamily: font.body.semibold, color: color.neutral.inkMuted, fontSize: 11, textAlign: "center" },
  sidebarLabel: { flexShrink: 1, fontSize: 14, textAlign: "left" },
  activeLabel: { fontFamily: font.body.bold, color: color.brand[700] },
});
