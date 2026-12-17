import React, { useId, useState } from "react";
import { Platform, StyleSheet, TextInput, TextInputProps, View } from "react-native";
import { color, font, radius, spacing } from "../theme/tokens";
import { Text } from "./Text";

type Props = TextInputProps & {
  label?: string;
  error?: string;
  ref?: React.Ref<React.ComponentRef<typeof TextInput>>;
};

export function TextField({ label, error, style, onFocus, onBlur, ref, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const errorId = useId();
  const webError = error && Platform.OS === "web"
    ? { "aria-invalid": true as const, "aria-describedby": errorId }
    : undefined;

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="bodySm" weight="semibold" color={color.neutral.inkMuted}>
          {label}
        </Text>
      ) : null}
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={color.neutral.inkFaint}
        selectionColor={color.brand[500]}
        style={[
          styles.input,
          focused && styles.inputFocused,
          error && styles.inputError,
          style,
        ]}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...webError}
        {...rest}
      />
      {error ? (
        <Text nativeID={errorId} variant="bodySm" color={color.status.urgent.strong}
          accessibilityLiveRegion="polite" role={Platform.OS === "web" ? "alert" : undefined}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  input: {
    minHeight: 48,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.neutral.borderStrong,
    backgroundColor: color.neutral.surface,
    paddingHorizontal: spacing.md,
    fontFamily: font.body.medium,
    fontSize: 16,
    color: color.neutral.ink,
  },
  inputFocused: {
    borderColor: color.brand[500],
  },
  inputError: {
    borderColor: color.status.urgent.base,
  },
});
