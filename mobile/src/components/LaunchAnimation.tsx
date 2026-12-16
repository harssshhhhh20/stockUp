import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet } from "react-native";
import { Logo } from "./Logo";
import { FrostedBackdrop } from "./FrostedScreen";
import { Text } from "./Text";
import { color } from "../theme/tokens";

export function LaunchAnimation({ ready }: { ready: boolean }) {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(
    Platform.OS === "web" ? window.matchMedia("(prefers-reduced-motion: reduce)").matches : null
  );
  const [finished, setFinished] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (Platform.OS === "web") return;
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      value => { if (active) setReduceMotion(value); },
      () => { if (active) setReduceMotion(false); }
    );
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!ready || reduceMotion !== false) return;
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 720, easing: Easing.linear, useNativeDriver: Platform.OS !== "web",
    });
    animation.start(({ finished }) => { if (finished) setFinished(true); });
    return () => animation.stop();
  }, [progress, ready, reduceMotion]);

  if (finished || (ready && reduceMotion !== false)) return null;
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.cover, { opacity: progress.interpolate({ inputRange: [0, .7, 1], outputRange: [1, 1, 0] }) }]}>
      <FrostedBackdrop />
      <Animated.View style={{ transform: [
        { translateY: progress.interpolate({ inputRange: [0, .35, .55, 1], outputRange: [-24, 4, 0, 0] }) },
        { scale: progress.interpolate({ inputRange: [0, .35, .55, 1], outputRange: [.85, 1.08, 1, 1] }) },
      ] }}>
        <Logo size={76} />
      </Animated.View>
      {ready && <Text variant="h1" color={color.brand[700]}>StockUp</Text>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});
