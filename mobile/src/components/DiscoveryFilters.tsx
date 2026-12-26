import React, { useEffect, useRef, useState } from "react";
import { Animated, Keyboard, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NearbyStore } from "../api/types";
import { matchShopNames } from "../lib/shopDiscovery";
import { color, frost, radius, spacing } from "../theme/tokens";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { Button } from "./Button";
import { CustomerIcon } from "./CustomerUI";
import { Text } from "./Text";
import { TextField } from "./TextField";

const availability = [{ value: "all", label: "All shops" }, { value: "accepting", label: "Accepting requests" },
  { value: "paused", label: "Paused" }] as const;
const sort = [{ value: "recommended", label: "Recommended" }, { value: "distance", label: "Nearest" },
  { value: "score", label: "Highest Bharosa" }] as const;
export type DiscoveryFilters = {
  query: string;
  availability: typeof availability[number]["value"];
  sort: typeof sort[number]["value"];
};
export const defaultShopFilters: DiscoveryFilters = { query: "", availability: "all", sort: "recommended" };

export function filterShops(shops: NearbyStore[], filters: DiscoveryFilters) {
  const matches = matchShopNames(shops, filters.query).filter(shop => filters.availability === "all"
    || (filters.availability === "paused" ? shop.acceptingRequests === false : shop.acceptingRequests !== false));
  if (filters.sort === "distance") matches.sort((a, b) => a.distanceKm - b.distanceKm);
  if (filters.sort === "score") matches.sort((a, b) => b.bharosa - a.bharosa);
  return matches;
}

export function FilterButton({ count, onPress, iconOnly = false }: { count: number; onPress: () => void; iconOnly?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={count ? `Filters, ${count} active` : "Filters"}
    onPress={onPress} style={({ pressed }) => [styles.toggle, iconOnly && styles.iconOnly, (pressed || count > 0) && styles.selected]}>
    <CustomerIcon name="filter" />
    {!iconOnly && <Text variant="bodySm" weight="bold">Filters</Text>}
    {count > 0 && <Text variant="caption" color={color.brand[600]}>{count}</Text>}
  </Pressable>;
}

export function ShopperSheet({ title, onClose, children, closeIcon, footer }: React.PropsWithChildren<{
  title: string; onClose: () => void; closeIcon?: boolean; footer?: React.ReactNode;
}>) {
  const insets = useSafeAreaInsets();
  const motion = useMotionEnabled();
  const progress = useRef(new Animated.Value(1)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [webHeight, setWebHeight] = useState<number>();
  useEffect(() => {
    const viewport = Platform.OS === "web" ? window.visualViewport : undefined;
    if (!closeIcon || !viewport) return;
    const update = () => setWebHeight(viewport.height);
    update();
    viewport.addEventListener("resize", update);
    return () => viewport.removeEventListener("resize", update);
  }, [closeIcon]);
  const gesture = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, state) => state.dy > 6 && state.dy > Math.abs(state.dx),
    onPanResponderMove: (_, state) => drag.setValue(Math.max(0, state.dy)),
    onPanResponderRelease: (_, state) => {
      drag.setValue(0);
      if (state.dy > 64 || (state.dy > 24 && state.vy > 0.65)) closeRef.current();
    },
    onPanResponderTerminate: () => drag.setValue(0),
  })).current;
  useEffect(() => {
    if (!motion) return;
    progress.setValue(0);
    const animation = Animated.spring(progress, { toValue: 1, ...motionTokens.spring, useNativeDriver: motionTokens.native, isInteraction: false });
    animation.start();
    return () => { animation.stop(); progress.setValue(1); };
  }, [motion, progress]);
  return <Modal visible transparent animationType="none" onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.overlay, webHeight ? { maxHeight: webHeight } : null]}>
      <Pressable style={styles.scrim} onPress={onClose} accessible={false} focusable={false} />
      <Animated.View accessibilityViewIsModal aria-modal role={Platform.OS === "web" ? "dialog" : undefined}
        accessibilityLabel={title} style={[styles.sheet, closeIcon && styles.locationSheet, { marginTop: insets.top + spacing.xs,
          marginBottom: closeIcon ? 0 : insets.bottom, paddingBottom: closeIcon ? insets.bottom : 0,
          opacity: closeIcon ? 1 : progress,
          transform: [{ translateY: Animated.add(drag, progress.interpolate({ inputRange: [0, 1], outputRange: [24, 0] })) }] }]}>
        {closeIcon && <View {...gesture.panHandlers} style={styles.grab}><View style={styles.grabLine} /></View>}
        <View style={styles.sheetHeader}>
          <Text variant="h2" accessibilityRole="header" style={styles.heading}>{title}</Text>
          {closeIcon ? <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
            <CustomerIcon name="close" />
          </Pressable> : <Button label="Done" variant="ghost" onPress={onClose} fullWidth={false} />}
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer && <View style={styles.sheetFooter}>{footer}</View>}
      </Animated.View>
    </KeyboardAvoidingView>
  </Modal>;
}

export function ShopFilterSheet({ value, onChange, onClose, showSearch = true, onRefresh }: {
  value: DiscoveryFilters; onChange: (filters: DiscoveryFilters) => void; onClose: () => void; showSearch?: boolean; onRefresh?: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const close = () => { Keyboard.dismiss(); onClose(); };
  return <ShopperSheet title="Filters" closeIcon onClose={close} footer={
    <View style={styles.filterActions}>
      <Button label="Clear filters" variant="secondary" onPress={() =>
        setDraft(showSearch ? defaultShopFilters : { ...defaultShopFilters, query: draft.query })} />
      <Button label="Apply filters" variant="basket" onPress={() => { onChange(draft); close(); }} />
    </View>
  }>
    {showSearch && <TextField label="Shop name" placeholder="Search shops by name" value={draft.query}
      onChangeText={query => setDraft(previous => ({ ...previous, query }))} returnKeyType="search" autoCorrect={false} />}
    <FilterOptions label="Availability" options={availability} selected={draft.availability}
      onSelect={choice => setDraft(previous => ({ ...previous, availability: choice }))} />
    <FilterOptions label="Sort by" options={sort} selected={draft.sort}
      onSelect={choice => setDraft(previous => ({ ...previous, sort: choice }))} />
    {onRefresh && <Button label="Refresh nearby shops" variant="ghost" onPress={onRefresh} />}
  </ShopperSheet>;
}

function FilterOptions<T extends string>({ label, options, selected, onSelect }: {
  label: string; options: readonly { label: string; value: T }[]; selected: T; onSelect: (value: T) => void;
}) {
  return <View style={styles.group}>
    <Text variant="bodySm" weight="bold">{label}</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.options}>
      {options.map(option => <Pressable key={option.value} accessibilityRole="radio"
        accessibilityState={{ checked: selected === option.value }} aria-checked={selected === option.value} onPress={() => onSelect(option.value)}
        style={[styles.toggle, selected === option.value && styles.selected]}>
        <Text variant="bodySm" weight="semibold">{option.label}</Text>
      </Pressable>)}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  toggle: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.xxs, paddingHorizontal: spacing.sm,
    borderRadius: radius.md, borderWidth: 1, borderColor: color.neutral.border, backgroundColor: color.neutral.surface },
  iconOnly: { minWidth: 46, minHeight: 46, paddingHorizontal: spacing.xs, justifyContent: "center" },
  selected: { backgroundColor: color.brand[100] },
  overlay: { flex: 1, alignItems: "center", justifyContent: "flex-end", paddingHorizontal: spacing.xs },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: frost.scrim },
  sheet: { width: "100%", maxWidth: 460, flexShrink: 1, borderRadius: radius.lg, backgroundColor: color.neutral.surface, overflow: "hidden" },
  locationSheet: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  grab: { height: 20, alignItems: "center", justifyContent: "center" },
  grabLine: { width: 36, height: 4, borderRadius: radius.pill, backgroundColor: color.neutral.borderStrong },
  close: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center" },
  sheetHeader: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  heading: { flex: 1 },
  sheetBody: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  sheetFooter: { flexShrink: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.xxs, paddingBottom: spacing.md },
  scroll: { flexGrow: 0, flexShrink: 1 },
  filterActions: { gap: spacing.xs },
  group: { gap: spacing.xs },
  options: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
});
