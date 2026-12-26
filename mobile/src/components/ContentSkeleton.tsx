import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, radius, spacing } from "../theme/tokens";

const highlightWidth = 90;

export function ContentSkeleton({ label, lines = 2, height }: { label: string; lines?: number; height?: number }) {
  const enabled = useMotionEnabled();
  const progress = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!enabled || !width) return;
    const shimmer = Animated.loop(Animated.timing(progress, {
      toValue: 1,
      duration: 1350,
      easing: Easing.linear,
      useNativeDriver: motionTokens.native,
      isInteraction: false,
    }));
    shimmer.start();
    return () => { shimmer.stop(); progress.setValue(0); };
  }, [enabled, progress, width]);

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [-highlightWidth, width] });
  return (
    <View accessibilityLabel={label} accessibilityState={{ busy: true }} accessible style={[styles.frame, { minHeight: height }]}>
      <View style={styles.lines} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {Array.from({ length: lines }, (_, index) => (
          <View key={index} style={[styles.bar, { width: index % 2 ? "80%" : "54%" }]}>
            {enabled && width > 0 && <Animated.View style={[styles.highlight, { transform: [{ translateX }] }]}>
              <LinearGradient colors={[color.brand[100], color.neutral.surface, color.brand[100]]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
            </Animated.View>}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { padding: spacing.md, borderRadius: radius.lg, backgroundColor: color.neutral.surface, justifyContent: "center" },
  lines: { gap: spacing.xs },
  bar: { height: 12, borderRadius: radius.sm, overflow: "hidden", backgroundColor: color.brand[100] },
  highlight: { width: highlightWidth, height: "100%", opacity: 0.6 },
});
