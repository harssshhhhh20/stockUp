import { useLayoutEffect, useRef, useState } from "react";
import { Animated, Keyboard, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { selectionFeedback } from "../lib/interactionFeedback";
import { isShopRangeMeters, shopRangeLabel } from "../lib/shopRange";
import { color, radius, spacing } from "../theme/tokens";
import { ShopperSheet } from "./DiscoveryFilters";
import { Button } from "./Button";
import { Text } from "./Text";
import { TextField } from "./TextField";

const indicatorInset = 5;
const presets = [100, 300, 500, 1000];
const choiceCount = presets.length + 1;

export function ShopRangePicker({ meters, onChange, showCustomValue = true, customInSheet = false }: {
  meters: number | null; onChange: (meters: number) => void; showCustomValue?: boolean; customInSheet?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [available, setAvailable] = useState(0);
  const { fontScale } = useWindowDimensions();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const presetIndex = meters == null ? -1 : presets.indexOf(meters);
  const custom = meters != null && presetIndex === -1;
  const activeIndex = custom ? presets.length : presetIndex;
  const innerWidth = Math.max(0, available - indicatorInset * 2 - 2);
  const minimumChoiceWidth = Math.max(44, Math.ceil(44 * fontScale));
  const columns = available ? Math.max(1, Math.min(choiceCount, Math.floor(innerWidth / minimumChoiceWidth))) : choiceCount;
  const choiceWidth = Math.floor(innerWidth / columns);
  const choiceHeight = Math.max(44, Math.ceil(16 * fontScale + 14));

  function choosePreset(value: number) {
    Keyboard.dismiss();
    setEditing(false);
    setError(undefined);
    onChange(value);
    if (value !== meters) selectionFeedback();
  }

  function applyCustom() {
    const input = draft.trim();
    const value = Number(input);
    if (!/^\d+$/.test(input) || !isShopRangeMeters(value)) {
      setError("Enter a whole number from 1 to 50,000 meters.");
      return;
    }
    choosePreset(value);
  }

  const editor = (
    <>
      <TextField label="Distance in meters" value={draft} inputMode="numeric" returnKeyType="done"
        onChangeText={value => { setDraft(value); setError(undefined); }}
        onSubmitEditing={applyCustom} error={error} placeholder="e.g. 750" />
      <Button label="Apply range" variant="secondary" onPress={applyCustom} />
    </>
  );

  return (
    <View style={styles.wrap} onLayout={({ nativeEvent }) => setAvailable(nativeEvent.layout.width)}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Search range" style={styles.choices}>
        {choiceWidth > 0 && activeIndex >= 0 && <RangeIndicator
          key={`${columns}:${choiceWidth}:${choiceHeight}`}
          x={(activeIndex % columns) * choiceWidth} y={Math.floor(activeIndex / columns) * choiceHeight}
          width={choiceWidth} height={choiceHeight} />}
        {presets.map(value => (
          <RangeChoice key={value} width={choiceWidth} height={choiceHeight} label={shopRangeLabel(value)} checked={value === meters} disabled={meters == null}
            onPress={() => choosePreset(value)} />
        ))}
        <RangeChoice label="Custom" width={choiceWidth} height={choiceHeight}
          accessibilityLabel="Custom range" accessibilityHint={custom ? `Current radius is ${meters} meters` : undefined}
          checked={custom} disabled={meters == null}
          onPress={() => {
            setDraft(custom ? String(meters) : "");
            setError(undefined);
            setEditing(true);
          }} />
      </View>
      {meters != null && custom && !editing && showCustomValue && <Text variant="bodySm" color={color.brand[600]}>{shopRangeLabel(meters)}</Text>}
      {editing && (customInSheet ? (
        <ShopperSheet title="Custom pickup radius" onClose={() => { Keyboard.dismiss(); setEditing(false); }}>
          {editor}
        </ShopperSheet>
      ) : editor)}
    </View>
  );
}

function RangeIndicator({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  const [position] = useState(() => new Animated.ValueXY({ x, y }));
  const lastTarget = useRef({ x, y });
  const motion = useMotionEnabled();
  useLayoutEffect(() => {
    const changed = lastTarget.current.x !== x || lastTarget.current.y !== y;
    lastTarget.current = { x, y };
    if (!motion) {
      position.setValue({ x, y });
      return;
    }
    if (!changed) return;
    const animation = Animated.timing(position, {
      toValue: { x, y }, duration: 225, easing: motionTokens.ease,
      useNativeDriver: false, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [x, y, motion, position]);

  return <Animated.View testID="pickup-radius-indicator" pointerEvents="none" style={[styles.indicator, {
    width, height, transform: position.getTranslateTransform(),
  }]} />;
}

function RangeChoice({ label, accessibilityLabel, accessibilityHint, checked, disabled, onPress, width, height }: {
  label: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  checked: boolean;
  disabled: boolean;
  onPress: () => void;
  width: number;
  height: number;
}) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={accessibilityLabel ?? label} accessibilityHint={accessibilityHint}
      accessibilityState={{ checked, disabled }} aria-checked={checked} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.choice, { height }, width ? { width } : styles.unmeasured, pressed && styles.pressed]}>
      <Text variant="caption" numberOfLines={1} style={styles.label} weight={checked ? "bold" : "semibold"}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  choices: { flexDirection: "row", flexWrap: "wrap", padding: indicatorInset, borderRadius: radius.md, backgroundColor: color.neutral.surface, borderWidth: 1, borderColor: color.neutral.border },
  choice: { minHeight: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 2 },
  unmeasured: { flex: 1, minWidth: 0 },
  label: { textTransform: "none", letterSpacing: 0 },
  indicator: { position: "absolute", top: indicatorInset, left: indicatorInset, borderRadius: radius.sm, backgroundColor: color.marigold[400] },
  pressed: { opacity: 0.72 },
});
