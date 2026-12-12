import React from "react";
import { StyleSheet, TextInput } from "react-native";
import { color, font, radius, spacing } from "../theme/tokens";

export function OtpInput({ value, onChange, length = 6, autoFocus = false }: {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  autoFocus?: boolean;
}) {
  return <TextInput
    accessibilityLabel={`${length}-digit code`}
    autoComplete="one-time-code"
    textContentType="oneTimeCode"
    autoFocus={autoFocus}
    keyboardType="number-pad"
    value={value}
    onChangeText={text => onChange(text.replace(/\D/g, "").slice(0, length))}
    style={styles.code}
  />;
}

const styles = StyleSheet.create({
  code: {
    minHeight: 56,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: color.neutral.borderStrong,
    borderRadius: radius.sm,
    backgroundColor: color.neutral.surface,
    color: color.neutral.ink,
    fontFamily: font.mono.bold,
    fontSize: 24,
    letterSpacing: 7,
    textAlign: "center",
  },
});
