import React, { useState } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { MAX_SHOP_RANGE_METERS, shopRangeLabel } from "../lib/shopRange";
import { color, radius, spacing } from "../theme/tokens";
import { Button } from "./Button";
import { Text } from "./Text";
import { TextField } from "./TextField";

const presets = [100, 300, 500, 1000];

export function ShopRangePicker({ meters, onChange }: { meters: number; onChange: (meters: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const custom = !presets.includes(meters);

  function choosePreset(value: number) {
    Keyboard.dismiss();
    setEditing(false);
    setError(undefined);
    onChange(value);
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

  return (
    <View style={styles.wrap}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Search range" style={styles.choices}>
        {presets.map(value => (
          <RangeChoice key={value} label={shopRangeLabel(value)} checked={!editing && value === meters}
            onPress={() => choosePreset(value)} />
        ))}
        <RangeChoice label={custom ? `Custom · ${shopRangeLabel(meters)}` : "Custom"}
          accessibilityLabel="Custom range" checked={editing || custom}
          onPress={() => {
            setDraft(custom ? String(meters) : "");
            setError(undefined);
            setEditing(true);
          }} />
      </View>
      {editing && (
        <>
          <TextField label="Distance in meters" value={draft} inputMode="numeric" returnKeyType="done"
            onChangeText={value => { setDraft(value); setError(undefined); }}
            onSubmitEditing={applyCustom} error={error} placeholder="e.g. 750" />
          <Button label="Apply range" variant="secondary" onPress={applyCustom} />
        </>
      )}
    </View>
  );
}

function RangeChoice({ label, accessibilityLabel, checked, onPress }: {
  label: string;
  accessibilityLabel?: string;
  checked: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked }} aria-checked={checked} onPress={onPress}
      style={({ pressed }) => [styles.choice, checked && styles.checked, pressed && styles.pressed]}>
      <Text variant="bodySm" weight="bold">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xxs },
  choice: {
    flexGrow: 1, minWidth: 46, minHeight: 44, justifyContent: "center", alignItems: "center",
    paddingHorizontal: 6, paddingVertical: 6, borderRadius: radius.sm, borderWidth: 1,
    borderColor: color.neutral.border, backgroundColor: color.neutral.surface,
  },
  checked: { backgroundColor: color.brand[100], borderColor: color.brand[500] },
  pressed: { opacity: 0.75 },
});
