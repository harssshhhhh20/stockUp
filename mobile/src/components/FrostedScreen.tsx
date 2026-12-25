import React from "react";
import { StyleSheet, View } from "react-native";
import { color } from "../theme/tokens";

export function FrostedScreen({ children }: React.PropsWithChildren) {
  return <View style={styles.screen}>{children}</View>;
}

export function FrostedBackdrop() {
  return <View pointerEvents="none" accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants" style={styles.backdrop} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.neutral.background },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: color.neutral.background },
});
