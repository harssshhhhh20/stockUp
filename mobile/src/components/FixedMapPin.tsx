import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { color } from "../theme/tokens";

export function FixedMapPin() {
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.anchor}>
    <Svg width={32} height={38} viewBox="0 0 32 38">
      <Path d="M16 37S2 24 2 16a14 14 0 1 1 28 0c0 8-14 21-14 21Z"
        fill={color.brand[500]} stroke={color.neutral.surface} strokeWidth={2} />
      <Circle cx={16} cy={15} r={5} fill={color.marigold[400]} />
    </Svg>
  </View>;
}

const styles = StyleSheet.create({
  anchor: { position: "absolute", top: "50%", left: "50%", transform: [{ translateX: -16 }, { translateY: -37 }], zIndex: 500 },
});
