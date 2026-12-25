import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { freshMarket } from "../theme/customerHome";
import { motionTokens, useMotionEnabled } from "../theme/motion";

export function FixedMapPin({ moving }: { moving: boolean }) {
  const motion = useMotionEnabled();
  const lift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!motion) { lift.setValue(0); return; }
    const animation = moving
      ? Animated.timing(lift, { toValue: -8, duration: motionTokens.press, easing: motionTokens.ease, useNativeDriver: motionTokens.native })
      : Animated.spring(lift, { toValue: 0, ...motionTokens.spring, useNativeDriver: motionTokens.native });
    animation.start();
    return () => animation.stop();
  }, [lift, motion, moving]);

  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.anchor}>
    <Animated.View style={{ transform: [{ translateY: lift }] }}>
      <Svg width={32} height={38} viewBox="0 0 32 38">
        <Path d="M16 37S2 24 2 16a14 14 0 1 1 28 0c0 8-14 21-14 21Z"
          fill={freshMarket.ink} stroke={freshMarket.surface} strokeWidth={2} />
        <Circle cx={16} cy={15} r={5} fill={freshMarket.flame} />
      </Svg>
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  anchor: { position: "absolute", top: "50%", left: "50%", transform: [{ translateX: -16 }, { translateY: -37 }], zIndex: 500 },
});
