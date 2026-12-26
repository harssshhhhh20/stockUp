import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, TextInput, View } from "react-native";
import { FadeIn } from "./Motion";
import { Text } from "./Text";
import { color, font, radius, spacing } from "../theme/tokens";
import { motionTokens, useMotionEnabled } from "../theme/motion";

type Props = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  autoFocus?: boolean;
  editable?: boolean;
  invalid?: boolean;
  onSubmit?: () => void;
};

export function OtpInput({ value, onChange, length = 6, autoFocus = false, editable = true, invalid = false, onSubmit }: Props) {
  const [focused, setFocused] = useState(false);
  const motion = useMotionEnabled();
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!invalid || !motion) { shake.setValue(0); return; }
    const animation = Animated.sequence([-4, 4, -2, 0].map(toValue =>
      Animated.timing(shake, { toValue, duration: 62, useNativeDriver: motionTokens.native, isInteraction: false }),
    ));
    animation.start();
    return () => animation.stop();
  }, [invalid, motion, shake]);

  return (
    <Animated.View style={[styles.field, { transform: [{ translateX: shake }] }]}>
      <View pointerEvents="none" style={styles.cells} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        {Array.from({ length }, (_, index) => (
          <View key={index} style={[styles.cell, invalid && styles.invalid,
            focused && index === Math.min(value.length, length - 1) && styles.active]}>
            {value[index] && <FadeIn key={value[index]} from={0} fromScale={0.88} duration={120}>
              <Text style={styles.digit}>{value[index]}</Text>
            </FadeIn>}
          </View>
        ))}
      </View>
      <TextInput
        accessibilityLabel={`${length}-digit code`}
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        autoFocus={autoFocus}
        keyboardType="number-pad"
        returnKeyType="go"
        value={value}
        editable={editable}
        caretHidden
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChangeText={text => onChange(text.replace(/\D/g, "").slice(0, length))}
        onSubmitEditing={onSubmit}
        style={styles.input}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  field: { minHeight: 54 },
  cells: { flexDirection: "row", gap: spacing.xxs },
  cell: { flex: 1, minWidth: 0, minHeight: 54, paddingVertical: spacing.xxs, borderWidth: 1,
    borderRadius: radius.md, borderColor: color.neutral.borderStrong, backgroundColor: color.neutral.surface,
    justifyContent: "center", alignItems: "center" },
  active: { borderWidth: 2, borderColor: color.neutral.ink, backgroundColor: color.brand[100] },
  invalid: { borderColor: color.status.urgent.strong },
  digit: { fontFamily: font.body.bold, fontSize: 22, fontVariant: ["tabular-nums"] },
  input: { ...StyleSheet.absoluteFill, color: "transparent", backgroundColor: "transparent", fontSize: 16, padding: 0 },
});
