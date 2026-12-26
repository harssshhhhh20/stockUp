import { useLayoutEffect, useRef, useState } from "react";
import { Animated, Keyboard, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { selectionFeedback } from "../lib/interactionFeedback";
import { MAX_SHOP_RANGE_METERS, shopRangeLabel } from "../lib/shopRange";
import { color, radius, spacing } from "../theme/tokens";
import { ShopperSheet } from "./DiscoveryFilters";
import { Button } from "./Button";
import { Text } from "./Text";
import { TextField } from "./TextField";

const indicatorInset = 5;
const presets = [100, 300, 500, 1000];
const choiceCount = presets.length + 1;

export function ShopRangePicker({ meters, onChange, showCustomValue = true, customInSheet = false }: {
  meters: number; onChange: (meters: number) => void; showCustomValue?: boolean; customInSheet?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [available, setAvailable] = useState(0);
  const { fontScale } = useWindowDimensions();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const custom = !presets.includes(meters);
  const activeIndex = custom || editing ? presets.length : presets.indexOf(meters);
  const motion = useMotionEnabled();
  const innerWidth = Math.max(0, available - indicatorInset * 2 - 2);
  const minimumChoiceWidth = Math.max(44, Math.ceil(44 * fontScale));
  const columns = available ? Math.max(1, Math.min(choiceCount, Math.floor(innerWidth / minimumChoiceWidth))) : choiceCount;
  const choiceWidth = Math.floor(innerWidth / columns);
  const choiceHeight = Math.max(44, Math.ceil(16 * fontScale + 14));
  const geometry = `${columns}:${choiceWidth}:${choiceHeight}`;
  const lastGeometry = useRef(geometry);
  const position = useRef(new Animated.ValueXY()).current;
  useLayoutEffect(() => {
    const target = { x: (activeIndex % columns) * choiceWidth, y: Math.floor(activeIndex / columns) * choiceHeight };
    const resized = lastGeometry.current !== geometry;
    lastGeometry.current = geometry;
    if (resized || !motion) { position.setValue(target); return; }
    const animation = Animated.spring(position, { toValue: target, ...motionTokens.radiusSelectionSpring,
      useNativeDriver: motionTokens.native, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [activeIndex, choiceHeight, choiceWidth, columns, geometry, motion, position]);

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
    if (!/^\d+$/.test(input) || value < 1 || value > MAX_SHOP_RANGE_METERS) {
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
        {choiceWidth > 0 && <Animated.View pointerEvents="none" style={[styles.indicator, {
          width: choiceWidth, height: choiceHeight, transform: position.getTranslateTransform(),
        }]} />}
        {presets.map(value => (
          <RangeChoice key={value} width={choiceWidth} height={choiceHeight} label={shopRangeLabel(value)} checked={!editing && value === meters}
            onPress={() => choosePreset(value)} />
        ))}
        <RangeChoice label="Custom" width={choiceWidth} height={choiceHeight}
          accessibilityLabel="Custom range" accessibilityHint={custom ? `Current radius is ${meters} meters` : undefined}
          checked={editing || custom}
          onPress={() => {
            setDraft(custom ? String(meters) : "");
            setError(undefined);
            setEditing(true);
          }} />
      </View>
      {custom && !editing && showCustomValue && <Text variant="bodySm" color={color.brand[600]}>{shopRangeLabel(meters)}</Text>}
      {editing && (customInSheet ? (
        <ShopperSheet title="Custom pickup radius" onClose={() => { Keyboard.dismiss(); setEditing(false); }}>
          {editor}
        </ShopperSheet>
      ) : editor)}
    </View>
  );
}

function RangeChoice({ label, accessibilityLabel, accessibilityHint, checked, onPress, width, height }: {
  label: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  checked: boolean;
  onPress: () => void;
  width: number;
  height: number;
}) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={accessibilityLabel ?? label} accessibilityHint={accessibilityHint}
      accessibilityState={{ checked }} aria-checked={checked} onPress={onPress}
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
