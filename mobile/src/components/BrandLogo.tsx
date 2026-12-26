import React, { useCallback, useRef } from "react";
import { Image, StyleSheet, View } from "react-native";
import { brandMark, useBrandLaunch } from "./LaunchAnimation";
import { Text } from "./Text";
import { spacing } from "../theme/tokens";

export function BrandLogo({ size = 40, variant = "mark", launchTarget = false }: {
  size?: number;
  variant?: "mark" | "lockup" | "word";
  launchTarget?: boolean;
}) {
  const { active, register } = useBrandLaunch();
  const node = useRef<React.ComponentRef<typeof View>>(null);
  const prepare = useCallback(() => {
    if (launchTarget && active) register(node.current);
  }, [active, launchTarget, register]);
  const hidden = active && launchTarget;

  return <View style={styles.brand} accessible={variant !== "mark"} accessibilityLabel={variant !== "mark" ? "StockUp" : undefined}>
    {variant !== "word" && <View ref={node} collapsable={false} onLayout={prepare} style={{ width: size, height: size, opacity: hidden ? 0 : 1 }}>
      <Image source={brandMark} fadeDuration={0} resizeMode="contain" style={styles.mark} />
    </View>}
    {variant !== "mark" && <Text variant="h2" style={{ fontSize: size * 0.67, lineHeight: size * 0.92 }}>StockUp</Text>}
  </View>;
}

const styles = StyleSheet.create({
  brand: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  mark: { width: "100%", height: "100%" },
});
