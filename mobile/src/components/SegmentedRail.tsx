import React, { useEffect, useRef } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { selectionFeedback } from "../lib/interactionFeedback";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, radius, spacing } from "../theme/tokens";
import { Text } from "./Text";

const inset = 5;

export function SegmentedRail<T>({ label, options, selected, onChange }: {
  label: string;
  options: readonly { key: T; label: string }[];
  selected: T;
  onChange: (selection: T) => void;
}) {
  const { fontScale } = useWindowDimensions();
  const width = Math.ceil(90 * Math.max(1, fontScale));
  const index = Math.max(0, options.findIndex(option => option.key === selected));
  const position = useRef(new Animated.Value(index * width)).current;
  const motion = useMotionEnabled();

  useEffect(() => {
    const target = index * width;
    if (!motion) { position.setValue(target); return; }
    const animation = Animated.timing(position, {
      toValue: target, duration: 220, easing: motionTokens.ease, isInteraction: false,
      useNativeDriver: motionTokens.native,
    });
    animation.start();
    return () => animation.stop();
  }, [index, motion, position, width]);

  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.rail}>
      <Animated.View pointerEvents="none" style={[styles.indicator, { width, transform: [{ translateX: position }] }]} />
      {options.map((option) => {
        const checked = selected === option.key;
        return <Pressable key={option.label} accessibilityRole="radio" accessibilityState={{ checked }}
          onPress={() => { if (!checked) { selectionFeedback(); onChange(option.key); } }}
          style={[styles.segment, { width }]}>
          <Text variant="bodySm" numberOfLines={1} weight={checked ? "bold" : "semibold"}>{option.label}</Text>
        </Pressable>;
      })}
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  rail: { flexDirection: "row", flexShrink: 0, padding: inset, backgroundColor: color.brand[100], borderRadius: radius.lg },
  indicator: { position: "absolute", left: inset, top: inset, bottom: inset, borderRadius: radius.md, backgroundColor: color.brand[300] },
  segment: { minHeight: 44, paddingVertical: spacing.xxs, alignItems: "center", justifyContent: "center" },
});
