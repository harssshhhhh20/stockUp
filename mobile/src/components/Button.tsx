import { StockUpBasketLoader } from "./StockUpBasketLoader";
import React, { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { color, font, radius, spacing } from "../theme/tokens";
import { motionTokens, useMotionEnabled } from "../theme/motion";

type Variant = "primary" | "basket" | "secondary" | "ghost" | "danger";

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  compactLoading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  fullWidth?: boolean;
  icon?: React.ReactNode;
};

export function Button({
  label,
  onPress,
  variant = "primary",
  loading = false,
  compactLoading = false,
  disabled = false,
  style,
  fullWidth = true,
  icon,
}: Props) {
  const isDisabled = disabled || loading;
  const motion = useMotionEnabled();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!motion || isDisabled) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [isDisabled, motion, scale]);
  const press = (toValue: number) => {
    if (!motion || isDisabled) return;
    Animated.timing(scale, { toValue, duration: motionTokens.press,
      easing: motionTokens.ease, useNativeDriver: motionTokens.native, isInteraction: false }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => press(0.98)}
      onPressOut={() => press(1)}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        variantStyles[variant],
        fullWidth && { alignSelf: "stretch" },
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      <Animated.View style={[styles.buttonContent, loading && styles.loadingLabel, { transform: [{ scale }] }]}>
        {icon}
        <Text style={[styles.label, labelStyles[variant]]}>{label}</Text>
      </Animated.View>
      {loading && (
        <View style={styles.spinner} pointerEvents="none" accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          {compactLoading ? <ActivityIndicator color={labelStyles[variant].color} /> : <StockUpBasketLoader size="inline" label={label} tint={labelStyles[variant].color} />}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    paddingVertical: 10,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  buttonContent: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs },
  label: {
    textAlign: "center",
    flexShrink: 1,
    fontFamily: font.body.bold,
    fontSize: 16,
    lineHeight: 21,
    includeFontPadding: false,
  },
  loadingLabel: { opacity: 0 },
  spinner: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.45,
  },
});

const variantStyles: Record<Variant, ViewStyle> = {
  primary: { backgroundColor: color.marigold[400] },
  basket: { backgroundColor: color.marigold[400] },
  secondary: {
    backgroundColor: color.neutral.surface,
    borderWidth: 1,
    borderColor: color.neutral.borderStrong,
  },
  ghost: { backgroundColor: "transparent" },
  danger: { backgroundColor: color.status.urgent.base },
};

const labelStyles: Record<Variant, { color: string }> = {
  primary: { color: color.neutral.ink },
  basket: { color: color.neutral.ink },
  secondary: { color: color.brand[600] },
  ghost: { color: color.neutral.ink },
  danger: { color: "#FFFFFF" },
};
