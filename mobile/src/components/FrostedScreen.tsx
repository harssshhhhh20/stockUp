import React, { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { color, frost } from "../theme/tokens";

export function FrostedScreen({ children }: React.PropsWithChildren) {
  return (
    <View style={styles.screen}>
      <FrostedBackdrop />
      {children}
    </View>
  );
}

export function FrostedBackdrop() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.backdrop]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={`stockup-sage-${id}`} cx="18%" cy="7%" rx="97%" ry="63%">
            <Stop offset="0" stopColor={frost.sage} stopOpacity={0.26} />
            <Stop offset="0.38" stopColor={frost.sage} stopOpacity={0.12} />
            <Stop offset="1" stopColor={frost.sage} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`stockup-clay-${id}`} cx="100%" cy="48%" rx="83%" ry="54%">
            <Stop offset="0" stopColor={frost.clay} stopOpacity={0.09} />
            <Stop offset="1" stopColor={frost.clay} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`stockup-gold-${id}`} cx="8%" cy="102%" rx="110%" ry="54%">
            <Stop offset="0" stopColor={frost.gold} stopOpacity={0.16} />
            <Stop offset="1" stopColor={frost.gold} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#stockup-sage-${id})`} />
        <Rect width="100%" height="100%" fill={`url(#stockup-clay-${id})`} />
        <Rect width="100%" height="100%" fill={`url(#stockup-gold-${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden" },
  backdrop: { backgroundColor: color.neutral.background },
});
