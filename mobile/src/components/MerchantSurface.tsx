import { useEffect, useState, type PropsWithChildren } from "react";
import { Animated, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { contentWidth } from "../theme/layoutStyles";
import { color, radius, spacing } from "../theme/tokens";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { freshMarket } from "../theme/customerHome";
import { selectionFeedback } from "../lib/interactionFeedback";
import { FadeIn, PressableScale } from "./Motion";
import { CustomerIcon } from "./CustomerUI";
import { TabIcon } from "./TabIcon";
import { Text } from "./Text";

const merchantOlive = "#373F25";


export function MerchantSurface({ title, subtitle, icon, onBack, children }: PropsWithChildren<{
  title: string; subtitle?: string; icon?: string; onBack?: () => void;
}>) {
  const { top } = useSafeAreaInsets();
  const focused = useIsFocused();
  return <View style={styles.screen}>
    {focused && <StatusBar style="light" />}
    <LinearGradient colors={[freshMarket.primary, merchantOlive]} start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }} style={{ paddingTop: top }}>
      <View style={[contentWidth.column, styles.header]}>
        {onBack && <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Go back" style={styles.back}>
          <View style={styles.backArrow}><CustomerIcon name="arrow" tint={color.neutral.onBrand} /></View>
        </Pressable>}
        <View style={styles.copy}>
          <Text accessibilityRole="header" weight="bold" color={color.neutral.onBrand} style={styles.title}>{title}</Text>
          {subtitle && <Text variant="bodySm" color={color.neutral.onBrand}>{subtitle}</Text>}
        </View>
        {icon && <View accessible={false} aria-hidden><TabIcon route={icon} focused={false} color={color.neutral.onBrand} /></View>}
      </View>
    </LinearGradient>
    <View style={styles.surface}>{children}</View>
  </View>;
}

export function MerchantFilters<T>({ label, options, selected, onChange }: {
  label: string; options: readonly { key: T; label: string }[]; selected: T; onChange: (key: T) => void;
}) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const columns = width >= 288 * Math.max(1, fontScale) ? options.length : 2;
  return <View accessibilityRole="radiogroup" accessibilityLabel={label}
    onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.filters}>
    {options.map(option => <FilterPill key={option.label} label={option.label} width={`${100 / columns}%`}
      checked={selected === option.key} onPress={() => { if (selected !== option.key) { selectionFeedback(); onChange(option.key); } }} />)}
  </View>;
}

function FilterPill({ label, checked, onPress, width }: { label: string; checked: boolean; onPress: () => void; width: `${number}%` }) {
  const [indicator] = useState(() => new Animated.Value(checked ? 1 : 0));
  const motion = useMotionEnabled();
  useEffect(() => {
    const target = checked ? 1 : 0;
    if (!motion) { indicator.setValue(target); return; }
    const transition = Animated.timing(indicator, { toValue: target, duration: 225, useNativeDriver: motionTokens.native,
      easing: motionTokens.ease, isInteraction: false });
    transition.start();
    return () => transition.stop();
  }, [checked, indicator, motion]);
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked }} aria-checked={checked}
    onPress={onPress} style={[styles.filterCell, { width }]}>
    <View style={styles.pill}>
      <Animated.View pointerEvents="none" style={[styles.indicator, { opacity: indicator }]} />
      <Text variant="caption" weight={checked ? "bold" : "semibold"} style={styles.filterText}>{label}</Text>
    </View>
  </Pressable>;
}

export function MerchantEmpty({ icon, title, detail }: { icon: string; title: string; detail: string }) {
  return <FadeIn fromScale={0.98} style={styles.empty}>
    <View style={styles.emblem}><TabIcon route={icon} focused={false} color={color.neutral.ink} /></View>
    <Text accessibilityRole="header" variant="h3" weight="bold" style={styles.center}>{title}</Text>
    <Text variant="bodySm" color={color.neutral.inkMuted} style={styles.center}>{detail}</Text>
  </FadeIn>;
}

export function MerchantRow({ label, detail, icon, onPress, danger }: {
  label: string; detail?: string; icon: string; onPress: () => void; danger?: boolean;
}) {
  const tint = danger ? color.status.urgent.strong : color.neutral.ink;
  return <PressableScale onPress={onPress} accessibilityLabel={label} scaleTo={0.98} style={styles.settingsRow}>
    <TabIcon route={icon} focused={false} color={tint} />
    <View style={styles.copy}>
      <Text weight="semibold" color={tint}>{label}</Text>
      {detail && <Text variant="bodySm" color={color.neutral.inkMuted}>{detail}</Text>}
    </View>
    <CustomerIcon name="arrow" size={16} tint={tint} />
  </PressableScale>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.neutral.background },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg,
    paddingTop: spacing.md, paddingBottom: spacing.xl + spacing.sm },
  copy: { minWidth: 0, flex: 1, gap: spacing.xxs },
  title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  back: { width: 44, height: 48, alignItems: "center", justifyContent: "center" },
  backArrow: { transform: [{ rotate: "180deg" }] },
  surface: { flex: 1, marginTop: -spacing.md, backgroundColor: color.neutral.background, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  filters: { flexDirection: "row", flexWrap: "wrap", rowGap: spacing.xxs },
  filterCell: { paddingHorizontal: 2, minHeight: 48, justifyContent: "center" },
  pill: { minHeight: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 3, paddingVertical: spacing.xxs,
    borderRadius: radius.pill, overflow: "hidden", backgroundColor: freshMarket.paper },
  indicator: { ...StyleSheet.absoluteFill, backgroundColor: freshMarket.accent },
  filterText: { textTransform: "none", letterSpacing: 0, textAlign: "center" },
  empty: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xxl, paddingHorizontal: spacing.md },
  emblem: { width: 56, height: 56, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: color.brand[100] },
  center: { textAlign: "center" },
  settingsRow: { flexDirection: "row", minHeight: 54, gap: spacing.sm, alignItems: "center",
    paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.neutral.border },
});
