import React, { useCallback, useRef } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import { brandMark, useBrandLaunch } from "./LaunchAnimation";
import { Text } from "./Text";
import { spacing, type } from "../theme/tokens";

export function BrandLogo({ size = 40, variant = "mark", launchTarget = false }: {
  size?: number;
  variant?: "mark" | "lockup" | "word";
  launchTarget?: boolean;
}) {
  const { active, docked, register, reveal } = useBrandLaunch();
  const node = useRef<React.ComponentRef<typeof View>>(null);
  const prepare = useCallback(() => {
    if (launchTarget && active) register(node.current);
  }, [active, launchTarget, register]);
  const hidden = active && launchTarget;
  const wordmarkOpacity = hidden && reveal ? reveal.interpolate({
    inputRange: [390, 550], outputRange: [0, 1], extrapolate: "clamp",
  }) : 1;

  return <View style={styles.brand} accessible={variant !== "mark"} accessibilityLabel={variant !== "mark" ? "StockUp" : undefined}>
    {variant !== "word" && <View ref={node} collapsable={false} onLayout={prepare} style={{ width: size, height: size }}>
      <Animated.View style={[styles.mark, { opacity: hidden ? docked ?? 0 : 1 }]}>
      <Image source={brandMark} fadeDuration={0} resizeMode="contain" style={styles.mark} />
      </Animated.View>
    </View>}
    {variant !== "mark" && <Animated.View style={{ opacity: wordmarkOpacity }}><Text variant="h2" style={type.wordmark}>StockUp</Text></Animated.View>}
  </View>;
}

const styles = StyleSheet.create({
  brand: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  mark: { width: "100%", height: "100%" },
});
