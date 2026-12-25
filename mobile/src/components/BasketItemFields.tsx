import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import type { BasketItemUnit } from "../api/types";
import { grocerySuggestions } from "../lib/grocerySuggestions";
import { UNITS_FOR, unitLabel } from "../lib/units";
import { animateLayout, useMotionEnabled } from "../theme/motion";
import { color, radius, spacing } from "../theme/tokens";
import { CustomerIcon } from "./CustomerUI";
import { QuantityStepper } from "./QuantityStepper";
import { Text } from "./Text";
import { TextField } from "./TextField";

export type BasketItemDraft = {
  productName: string;
  quantity: string;
  unit: BasketItemUnit;
  brand: string;
  notes: string;
};

export const basketUnits = UNITS_FOR.GROCERY;

export function BasketUnitButton({ unit, expanded, compact, disabled, onPress }: {
  unit: BasketItemUnit; expanded?: boolean; compact?: boolean; disabled?: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`Unit: ${unitLabel(unit)}`}
    accessibilityState={{ expanded, disabled }} aria-expanded={expanded} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.unitButton, compact ? styles.compactUnit : styles.fullUnit, pressed && styles.pressed]}>
    <Text variant={compact ? "bodySm" : "body"} weight="semibold">{unitLabel(unit)}</Text>
    <CustomerIcon name="down" size={14} />
  </Pressable>;
}

export function BasketUnitOptions({ unit, onSelect }: { unit: BasketItemUnit; onSelect: (value: BasketItemUnit) => void }) {
  return <View style={styles.units} accessibilityRole="radiogroup" accessibilityLabel="Quantity unit">
    {basketUnits.map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: value === unit }}
      aria-checked={value === unit}
      onPress={() => onSelect(value)} style={[styles.unit, value === unit && styles.selected]}>
      <Text variant="bodySm" weight="semibold">{unitLabel(value)}</Text>
    </Pressable>)}
  </View>;
}

export function BasketItemFields({ item, itemNumber, onChange, invalid, inSheet, disabled }: {
  item: BasketItemDraft; itemNumber: number; onChange: (patch: Partial<BasketItemDraft>) => void;
  invalid: boolean; inSheet?: boolean; disabled?: boolean;
}) {
  const [showNotes, setShowNotes] = useState(!!item.notes || !!inSheet);
  const [showUnits, setShowUnits] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const nameInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const quantityInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const motion = useMotionEnabled();
  const matches = showSuggestions ? grocerySuggestions(item.productName) : [];

  function finishName(suggestion?: string) {
    if (suggestion) onChange({ productName: suggestion });
    setShowSuggestions(false);
    quantityInput.current?.focus();
  }

  return <View style={styles.fields}>
    <View>
      {inSheet && <View pointerEvents="none" style={styles.searchIcon}><CustomerIcon name="search" size={18} /></View>}
      <TextField ref={nameInput} label={inSheet ? undefined : "Item name"} accessibilityLabel={`Item ${itemNumber} name`}
        placeholder="e.g. Amul milk" value={item.productName} returnKeyType="next" submitBehavior="submit"
        autoCorrect={false} editable={!disabled} onSubmitEditing={() => finishName()}
        onFocus={() => setShowSuggestions(true)}
        onChangeText={productName => { setShowSuggestions(true); onChange({ productName }); }}
        style={inSheet ? [styles.searchInput, !item.productName && styles.noClear] : undefined}
        error={invalid && !item.productName.trim() ? "Enter an item name." : undefined} />
      {inSheet && !!item.productName && <Pressable accessibilityRole="button" accessibilityLabel="Clear item name"
        onPress={() => { onChange({ productName: "" }); nameInput.current?.focus(); }} style={styles.clear}>
        <View style={styles.clearMark}><CustomerIcon name="close" size={13} /></View>
      </Pressable>}
    </View>
    {matches.length > 0 && <View style={styles.suggestions}>
      {matches.map(name => <Pressable accessibilityRole="button" key={name} onPress={() => finishName(name)}
        style={({ pressed }) => [styles.suggestion, pressed && styles.selected]}>
        <Text variant="bodySm" weight="semibold">{name}</Text>
      </Pressable>)}
      <Pressable accessibilityRole="button" onPress={() => finishName()} style={styles.suggestion}>
        <Text variant="bodySm">Use “{item.productName.trim()}”</Text>
      </Pressable>
    </View>}
    <View style={styles.controls}>
      <QuantityStepper hideLabel itemNumber={itemNumber} value={item.quantity} inputRef={quantityInput}
        disabled={disabled} onChange={quantity => {
          setShowSuggestions(false);
          onChange({ quantity: quantity.replace(/[^0-9.]/g, "") });
        }} />
      <BasketUnitButton unit={item.unit} expanded={showUnits} disabled={disabled} onPress={() => {
        setShowSuggestions(false);
        animateLayout(motion);
        setShowUnits(open => !open);
      }} />
    </View>
    {showUnits && <BasketUnitOptions unit={item.unit} onSelect={unit => { onChange({ unit }); setShowUnits(false); }} />}
    {invalid && !(Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0) &&
      <Text variant="bodySm" color={color.status.urgent.strong}>Enter a positive quantity.</Text>}
    {showNotes ? <TextField accessibilityLabel="Item notes" multiline value={item.notes} editable={!disabled}
      onFocus={() => setShowSuggestions(false)} onChangeText={notes => onChange({ notes })}
      placeholder="Add note (optional)" style={styles.note} />
      : <Pressable accessibilityRole="button" onPress={() => { animateLayout(motion); setShowNotes(true); setShowSuggestions(false); }}
        style={styles.noteLink}>
        <Text variant="bodySm" weight="semibold" color={color.status.attention.strong}>Add note</Text>
      </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  fields: { gap: spacing.sm },
  controls: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  unitButton: { minHeight: 48, flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    gap: spacing.xxs, backgroundColor: color.brand[100], borderRadius: radius.md, paddingHorizontal: spacing.sm },
  fullUnit: { flexGrow: 1, minWidth: 76 },
  compactUnit: { minHeight: 44, minWidth: 44, paddingHorizontal: spacing.xxs },
  pressed: { opacity: 0.7 },
  units: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xxs },
  unit: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: spacing.xs,
    borderRadius: radius.sm, backgroundColor: color.neutral.background },
  selected: { backgroundColor: color.marigold[400] },
  searchInput: { paddingLeft: 44, paddingRight: 46 },
  noClear: { paddingRight: spacing.sm },
  searchIcon: { position: "absolute", left: spacing.sm, top: 15, zIndex: 1 },
  clear: { position: "absolute", right: 2, top: 2, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  clearMark: { width: 23, height: 23, alignItems: "center", justifyContent: "center", borderRadius: radius.pill,
    backgroundColor: color.neutral.surfaceMuted },
  suggestions: { borderRadius: radius.md, backgroundColor: color.neutral.background, overflow: "hidden" },
  suggestion: { minHeight: 44, paddingHorizontal: spacing.sm, justifyContent: "center" },
  noteLink: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center", paddingHorizontal: spacing.xxs },
  note: { minHeight: 64, textAlignVertical: "top" },
});
