import React, { useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { color, font, radius, spacing } from "../theme/tokens";

type Props = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  autoFocus?: boolean;
  editable?: boolean;
  onSubmit?: () => void;
};

export function OtpInput({ value, onChange, length = 6, autoFocus = false, editable = true, onSubmit }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      accessibilityLabel={`${length}-digit code`}
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      autoFocus={autoFocus}
      keyboardType="number-pad"
      returnKeyType="go"
      value={value}
      editable={editable}
      placeholder={"–".repeat(length)}
      placeholderTextColor={color.neutral.inkFaint}
      selectionColor={color.brand[500]}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, length))}
      onSubmitEditing={onSubmit}
      style={[styles.code, focused && styles.focused]}
    />
  );
}

const styles = StyleSheet.create({
  code: {
    minHeight: 56,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: color.neutral.borderStrong,
    borderRadius: radius.md,
    backgroundColor: color.neutral.surface,
    color: color.neutral.ink,
    fontFamily: font.mono.bold,
    fontSize: 23,
    letterSpacing: 4,
    textAlign: "center",
  },
  focused: { borderColor: color.brand[500] },
});
