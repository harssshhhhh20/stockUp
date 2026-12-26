import React, { useEffect, useId, useRef, useState } from "react";
import { Animated, Platform, StyleSheet, TextInput, TextInputProps, View } from "react-native";
import { color, font, radius, spacing } from "../theme/tokens";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { FadeIn } from "./Motion";
import { Text } from "./Text";

type Props = TextInputProps & {
  label?: string;
  error?: string;
  ref?: React.Ref<React.ComponentRef<typeof TextInput>>;
};

export function TextField({ label, error, style, onFocus, onBlur, ref, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const errorId = useId();
  const motion = useMotionEnabled();
  const focus = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!motion) { focus.setValue(focused ? 1 : 0); return; }
    const animation = Animated.timing(focus, { toValue: focused ? 1 : 0, duration: 180,
      useNativeDriver: motionTokens.native, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [focus, focused, motion]);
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
      <View>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={color.neutral.inkFaint}
        selectionColor={color.brand[500]}
        style={[
          styles.input,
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
      {!error && <Animated.View pointerEvents="none" style={[styles.focusRing, { opacity: focus }]} />}
      </View>
      {error ? (
        <FadeIn from={3} duration={180}><Text nativeID={errorId} variant="bodySm" color={color.status.urgent.strong}
          accessibilityLiveRegion="polite" role={Platform.OS === "web" ? "alert" : undefined}>
          {error}
        </Text></FadeIn>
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
  focusRing: { ...StyleSheet.absoluteFill, borderWidth: 2, borderRadius: radius.md, borderColor: color.brand[300] },
  inputError: {
    borderColor: color.status.urgent.base,
  },
});
