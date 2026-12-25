import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet } from "react-native";
import { StockUpBasketLoader } from "./StockUpBasketLoader";
import { color } from "../theme/tokens";
import { motionTokens, useMotionEnabled } from "../theme/motion";

export function LaunchAnimation({ ready }: { ready: boolean }) {
  const motion = useMotionEnabled();
  const [finished, setFinished] = useState(false);
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!ready) return;
    if (!motion) {
      setFinished(true);
      return;
    }
    const animation = Animated.timing(opacity, {
      toValue: 0, duration: motionTokens.exit, easing: motionTokens.ease,
      useNativeDriver: motionTokens.native, isInteraction: false,
    });
    animation.start(({ finished: complete }) => { if (complete) setFinished(true); });
    return () => animation.stop();
  }, [motion, opacity, ready]);

  if (finished || (ready && !motion)) return null;
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.cover, { opacity }]}>
      <StockUpBasketLoader />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    backgroundColor: color.neutral.background,
    zIndex: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});
