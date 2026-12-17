import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { color, font, radius, spacing } from "../theme/tokens";

type Variant = "primary" | "basket" | "secondary" | "ghost" | "danger";

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  fullWidth?: boolean;
};

export function Button({
  label,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  style,
  fullWidth = true,
}: Props) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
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
      <Text style={[styles.label, labelStyles[variant], loading && styles.loadingLabel]}>{label}</Text>
      {loading && (
        <View style={styles.spinner} pointerEvents="none" accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          <ActivityIndicator color={labelStyles[variant].color} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    paddingVertical: 10,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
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
  primary: { backgroundColor: color.brand[500] },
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
  primary: { color: "#FFFFFF" },
  basket: { color: color.neutral.ink },
  secondary: { color: color.brand[600] },
  ghost: { color: color.neutral.ink },
  danger: { color: "#FFFFFF" },
};
