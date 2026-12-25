import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, View, useWindowDimensions } from "react-native";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, font, type } from "../theme/tokens";

export function AnimatedQuantity({ value, size = "caption", animate = true }: {
  value: number | string;
  size?: "caption" | "bodySm" | "body";
  animate?: boolean;
}) {
  const motionEnabled = useMotionEnabled();
  const motion = motionEnabled && animate;
  const { fontScale } = useWindowDimensions();
  const lineHeight = type[size].lineHeight * fontScale;
  const previous = useRef(value);
  const progress = useRef(new Animated.Value(1)).current;
  const [outgoing, setOutgoing] = useState<number | string | null>(null);

  useEffect(() => {
    const last = previous.current;
    previous.current = value;
    if (!motion) {
      progress.setValue(1);
      setOutgoing(null);
      return;
    }
    if (last === value) return;

    setOutgoing(last);
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1, duration: motionTokens.count, easing: motionTokens.ease,
      useNativeDriver: motionTokens.native, isInteraction: false,
    });
    animation.start(({ finished }) => { if (finished) setOutgoing(null); });
    return () => animation.stop();
  }, [motion, progress, value]);

  const active = motion && outgoing !== null;
  const direction = outgoing !== null && Number(outgoing) > Number(value) ? -1 : 1;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      testID="animated-quantity" style={[styles.window, { height: lineHeight }]}>
      <Animated.Text allowFontScaling={false} numberOfLines={1} style={[styles.figure, { lineHeight, fontSize: type[size].fontSize * fontScale },
        active && {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [direction * lineHeight * 0.45, 0] }) }],
        }]}>
        {value}
      </Animated.Text>
      {active && (
        <Animated.Text allowFontScaling={false} numberOfLines={1} testID="outgoing-quantity" style={[styles.figure, styles.outgoing,
          { lineHeight, fontSize: type[size].fontSize * fontScale,
            opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -direction * lineHeight * 0.45] }) }] }]}>
          {outgoing}
        </Animated.Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  window: { overflow: "hidden", position: "relative", alignItems: "center" },
  figure: { color: color.brand[700], fontFamily: font.mono.bold, fontVariant: ["tabular-nums"], includeFontPadding: false, textAlign: "center" },
  outgoing: { position: "absolute" },
});
