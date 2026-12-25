import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { Logo } from "./Logo";
import { color, spacing } from "../theme/tokens";

const groceries = [
  { left: 26, art: <Path d="M8 14 15 4h18l5 10v32H8z M8 14h30 M24 14v32" fill="#DAE8FA" /> },
  { left: 53, art: <><Path d="M22 18c-12-4-13-11-9-14 5-3 10 1 11 9 3-9 8-10 10-6s-3 9-8 12" fill="#8EAE86" /><Path d="M14 20c1-6 18-7 20 0 1 6-10 24-16 28-4-4-7-22-4-28z" fill="#D49055" /></> },
  { left: 79, art: <><Rect x="9" y="9" width="28" height="37" rx="3" fill="#EDCF80" /><Path d="M10 16h26 M10 39h26 M18 26h10" /></> },
];

const artworkWidth = { screen: 150, section: 96, inline: 42 };

export function StockUpBasketLoader({ label = "Loading StockUp", size = "screen", tint, style }: {
  label?: string;
  size?: keyof typeof artworkWidth;
  tint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const scale = artworkWidth[size] / artworkWidth.screen;
  const motion = useMotionEnabled();
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!motion) return;
    const loop = Animated.loop(Animated.timing(phase, {
      toValue: 1, duration: motionTokens.loader, easing: Easing.linear,
      useNativeDriver: motionTokens.native, isInteraction: false,
    }));
    loop.start();
    return () => { loop.stop(); phase.setValue(0); };
  }, [motion, phase]);

  return (
    <View style={[styles.loader, size === "screen" && styles.screen, style]} accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityState={{ busy: true }} testID="stockup-basket-loader">
      <View style={[styles.illustration, { width: 150 * scale, height: 112 * scale }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.shadow, { bottom: 4 * scale, left: 32 * scale, width: 86 * scale, height: 8 * scale }, motion && {
          opacity: phase.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0.16, 0.23, 0.16] }),
          transform: [{ scaleX: phase.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0.93, 1, 0.93] }) }],
        }]} />
        <Animated.View style={[StyleSheet.absoluteFill, motion && {
          transform: [{ translateY: phase.interpolate({ inputRange: [0, 0.32, 0.39, 0.46, 0.52, 0.60, 0.68, 0.84, 1],
            outputRange: [0, scale, 0, scale, 0, scale, 0, 0, 0] }) }],
        }]}>
          <Svg style={[styles.basket, { top: 29 * scale, left: 23 * scale }]} width={104 * scale} height={76 * scale} viewBox="0 0 104 76">
            <Path d="M26 34 40 10Q52 1 64 10l14 24" stroke={tint ?? color.brand[600]} strokeWidth={4} fill="none" />
          </Svg>
          {groceries.map(({ left, art }, index) => {
            const start = index * 0.13;
            const emerge = [start, start + 0.12, start + 0.33, 0.85, 1];
            return <Animated.View key={left} style={[styles.item, { left: left * scale, top: 19 * scale }, motion && {
              opacity: phase.interpolate({ inputRange: emerge, outputRange: [0, 1, 1, 1, 0], extrapolate: "clamp" }),
              transform: [{ translateY: phase.interpolate({ inputRange: emerge, outputRange: [-12 * scale, -12 * scale, 5 * scale, 5 * scale, 24 * scale], extrapolate: "clamp" }) }],
            }]}>
              <Svg width={46 * scale} height={52 * scale} viewBox="0 0 46 52" stroke={color.brand[700]} strokeWidth={1.6} strokeLinejoin="round">{art}</Svg>
            </Animated.View>;
          })}
          <Svg style={[styles.basket, { top: 29 * scale, left: 23 * scale }]} width={104 * scale} height={76 * scale} viewBox="0 0 104 76">
            <Path d="M8 36h88l-9 30a6 6 0 0 1-6 4H23a6 6 0 0 1-6-4z" fill={tint ?? color.brand[500]} />
            <Path d="M7 36h90 M34 48l3 11 M52 48v11 M70 48l-3 11" stroke={tint ? color.brand[700] : "#E5F4EE"} strokeWidth={3} strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </View>
      {size === "screen" && (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Logo variant="word" size={28} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { alignItems: "center", alignSelf: "center", gap: spacing.xs },
  screen: { alignSelf: "stretch", paddingHorizontal: spacing.lg },
  illustration: { overflow: "hidden" },
  basket: { position: "absolute" },
  shadow: { position: "absolute", borderRadius: 8, backgroundColor: color.brand[700], opacity: 0.18 },
  item: { position: "absolute" },
});
