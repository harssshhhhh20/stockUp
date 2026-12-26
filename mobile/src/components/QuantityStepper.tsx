import React, { useState } from "react";
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { selectionFeedback } from "../lib/interactionFeedback";
import { color, radius, spacing } from "../theme/tokens";
import { AnimatedQuantity } from "./AnimatedQuantity";
import { Text } from "./Text";
import { TextField } from "./TextField";

type Props = {
  value: string;
  itemNumber: number;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
  onChange: (value: string) => void;
  compact?: boolean;
  hideLabel?: boolean;
  disabled?: boolean;
  max?: number;
  accessibilityLabel?: string;
};

export function QuantityStepper({ value, itemNumber, inputRef, onChange, compact, hideLabel, disabled, max, accessibilityLabel }: Props) {
  const [editing, setEditing] = useState(false);
  const { fontScale } = useWindowDimensions();
  const quantity = Number(value);
  const valid = Number.isFinite(quantity) && quantity > 0;
  const showCounter = !editing && valid && value.length <= 6;
  const whole = Number(value.split(".")[0]);
  const [ , fraction] = value.split(".");
  const canIncrease = Number.isSafeInteger(whole + 1) && (valid || quantity === 0)
    && (max == null || quantity < max);
  const canDecrease = valid && quantity > 1 && Number.isSafeInteger(whole);

  function step(delta: -1 | 1) {
    if (delta === 1 ? !canIncrease : !canDecrease) return;
    const candidate = String(whole + delta) + (fraction ? "." + fraction : "");
    const next = max != null && Number(candidate) > max ? String(max) : candidate;
    selectionFeedback();
    onChange(next);
  }

  return (
    <View style={styles.group}>
      {!hideLabel && <Text variant="bodySm" weight="semibold" color={color.neutral.inkMuted}>Quantity</Text>}
      <View style={[styles.controls, compact && styles.compactControls]}>
        <StepButton label={`Decrease item ${itemNumber} quantity`} direction={-1}
          disabled={disabled || !canDecrease} compact={compact} onPress={() => step(-1)} />
        <View style={[styles.inputWrap, compact && { width: Math.max(46, Math.min(90, (value.length + 1) * 9 * fontScale)) }]}>
          <TextField ref={inputRef} accessibilityLabel={accessibilityLabel ?? `Item ${itemNumber} quantity`}
            value={value} keyboardType="decimal-pad"
            editable={!disabled} style={[styles.input, compact && styles.compactInput, showCounter && styles.hiddenInputText]}
            onFocus={() => setEditing(true)} onBlur={() => setEditing(false)}
            onChangeText={onChange} />
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
            style={[styles.counter, !showCounter && styles.hiddenCounter]}>
            <AnimatedQuantity value={value} size={compact ? "bodySm" : "body"} animate={!editing} />
          </View>
        </View>
        <StepButton label={`Increase item ${itemNumber} quantity`} direction={1}
          disabled={disabled || !canIncrease} compact={compact} onPress={() => step(1)} />
      </View>
    </View>
  );
}

function StepButton({ label, direction, disabled, onPress, compact }: {
  label: string; direction: -1 | 1; disabled: boolean; onPress: () => void; compact?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.step, direction === 1 && styles.stepPlus, compact && styles.compactStep,
        pressed && styles.pressed, disabled && styles.disabled]}>
      <Svg width={18} height={18} viewBox="0 0 24 24" accessible={false}>
        <Path d={direction === 1 ? "M5 12h14M12 5v14" : "M5 12h14"} stroke={color.brand[700]}
          strokeWidth={2} strokeLinecap="round" />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.xxs, alignSelf: "flex-start" },
  controls: { flexDirection: "row", alignItems: "center", gap: spacing.xxs },
  compactControls: { gap: 2 },
  inputWrap: { width: 88, position: "relative" },
  input: { textAlign: "center", paddingHorizontal: spacing.xxs },
  compactInput: { minHeight: 44, paddingVertical: spacing.xxs, fontSize: 14 },
  hiddenInputText: { color: "transparent" },
  counter: { ...StyleSheet.absoluteFill, justifyContent: "center", alignItems: "center" },
  hiddenCounter: { opacity: 0 },
  step: {
    width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.sm,
    backgroundColor: color.neutral.background,
  },
  stepPlus: { backgroundColor: color.brand[100] },
  compactStep: { width: 44, height: 44 },
  pressed: { opacity: 0.65 },
  disabled: { opacity: 0.6 },
});
