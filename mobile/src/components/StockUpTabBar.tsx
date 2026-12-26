import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { NotificationApi } from "../api/endpoints";
import { useLaunchReveal } from "./LaunchAnimation";
import { TabIcon } from "./TabIcon";
import { color, font, frost, radius, spacing, type } from "../theme/tokens";
import { selectionFeedback } from "../lib/interactionFeedback";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { useOpaqueMaterials } from "../theme/materials";

const markerInset = 4;
const markerWidth = 40;
const markerHeight = 32;

export function StockUpTabBar({ state, descriptors, navigation, insets, sidebar }: BottomTabBarProps & { sidebar: boolean }) {
  const launchReveal = useLaunchReveal(0.55, 0.98);
  const customer = state.routes.some(route => route.name === "Home");
  const routes = customer ? state.routes.filter(route => route.name !== "Updates") : state.routes;
  const activeKey = state.routes[state.index]?.key;
  const activeIndex = routes.findIndex(route => route.key === activeKey);
  const [unread, setUnread] = useState(0);
  const [barWidth, setBarWidth] = useState(0);
  const slotWidth = sidebar ? 0 : barWidth / routes.length;
  const markerOffset = useRef(new Animated.Value(0)).current;
  const previous = useRef({ slotWidth: 0, activeIndex: -1 });
  const motion = useMotionEnabled();
  const opaque = useOpaqueMaterials();

  useEffect(() => {
    if (customer) return;
    let live = true;
    let busy = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        const result = await NotificationApi.unreadCount();
        if (live && Number.isFinite(result.unreadCount)) setUnread(result.unreadCount);
      } catch {
        // Retain the last known count until updates reconnect.
      } finally {
        busy = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => { live = false; clearInterval(timer); };
  }, [activeKey, customer]);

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
      easing: motionTokens.ease,
      useNativeDriver: motionTokens.native,
    });
    slide.start();
    return () => slide.stop();
  }, [activeIndex, customer, markerOffset, motion, slotWidth]);

  return (
    <Animated.View style={[
      launchReveal,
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
            style={[styles.marker, { left: (slotWidth - markerWidth) / 2, transform: [{ translateX: markerOffset }] }]} />
        )}
        {routes.map(route => {
          const { options } = descriptors[route.key];
          const selected = activeKey === route.key;
          const hasUnread = !customer && route.name === "Updates" && unread > 0;
          const label = route.name === "You" ? "Account"
            : typeof options.tabBarLabel === "string" ? options.tabBarLabel : route.name;
          return (
            <Pressable key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={hasUnread ? `${label}, ${unread} unread` : options.tabBarAccessibilityLabel ?? label}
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
                pressed && styles.pressed]}>
              <View style={styles.iconSlot}>
                {selected && slotWidth === 0 && <View pointerEvents="none" style={[styles.marker, styles.initialMarker]} />}
                <DockIcon route={route.name} selected={selected} motion={motion} />
                {hasUnread && <View style={styles.badge} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Text style={styles.badgeLabel}>{unread > 99 ? "99+" : unread}</Text>
                </View>}
              </View>
              <Text style={[styles.label, sidebar && styles.sidebarLabel, selected && styles.activeLabel]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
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
  marker: { position: "absolute", top: markerInset + 4, width: markerWidth, height: markerHeight,
    borderRadius: radius.md, backgroundColor: color.brand[300] },
  iconSlot: { width: markerWidth, height: markerHeight, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -2, left: 27, minWidth: 16, minHeight: 16,
    paddingHorizontal: 3, borderRadius: radius.pill, backgroundColor: color.neutral.ink, alignItems: "center" },
  badgeLabel: { fontSize: 10, color: color.neutral.onBrand, fontFamily: font.body.bold },
  initialMarker: { left: 0, top: 0 },
  item: {
    flex: 1, minWidth: 0, minHeight: 48, alignItems: "center",
    justifyContent: "flex-start", gap: 2, paddingTop: 4, paddingBottom: 4, paddingHorizontal: 2,
    borderRadius: radius.md,
  },
  sidebarItem: { flex: 0, flexDirection: "row", justifyContent: "flex-start", minHeight: 52,
    gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  pressed: { opacity: 0.75 },
  label: { fontFamily: font.body.semibold, color: color.neutral.inkMuted, ...type.navigation, textAlign: "center" },
  sidebarLabel: { flexShrink: 1, fontSize: 14, textAlign: "left" },
  activeLabel: { fontFamily: font.body.bold, color: color.brand[700] },
});
