import React, { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../state/AuthContext";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { ShopRangePicker } from "../../components/ShopRangePicker";
import { useToast } from "../../components/Toast";
import { BasketApi } from "../../api/endpoints";
import { BasketItemUnit } from "../../api/types";
import { ApiError } from "../../api/client";
import { color, frost, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { useShoppingArea } from "../../state/ShoppingArea";
import { UNITS_FOR, unitLabel } from "../../lib/units";
import { grocerySuggestions } from "../../lib/grocerySuggestions";
import { MAX_SHOP_RANGE_METERS } from "../../lib/shopRange";

type Draft = {
  productName: string;
  quantity: string;
  unit: BasketItemUnit;
  brand: string;
  notes: string;
};

const category = "GROCERY";
const units = UNITS_FOR[category];
const EMPTY_STORES: string[] = [];

function emptyDraft(): Draft {
  return { productName: "", quantity: "1", unit: units[0], brand: "", notes: "" };
}

export function CreateBasketScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const toast = useToast();
  // Set when the shopper came back from picking specific shops.
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const legacyStorageKey = "stockup.basketDraft." + (profile?.id ?? profile?.email);
  const storageKey = legacyStorageKey + ".groceries";
  const [restoredStores, setRestoredStores] = useState<string[]>(EMPTY_STORES);
  const storeIds: string[] = route.params?.storeIds ?? restoredStores;
  const targeted = !!storeIds?.length;
  const { coords, open, rangeMeters: shoppingRange } = useShoppingArea();
  const areaKey = coords ? `${coords.latitude},${coords.longitude}` : null;
  const previousArea = useRef(areaKey);
  useEffect(() => {
    if (previousArea.current && areaKey && previousArea.current !== areaKey) {
      setRestoredStores([]);
      nav.setParams({ storeIds: [] });
    }
    previousArea.current = areaKey;
  }, [areaKey, nav]);
  const [items, setItems] = useState<Draft[]>(() => [emptyDraft()]);
  const [rangeMeters, setRangeMeters] = useState<number>(route.params?.rangeMeters ?? shoppingRange);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [unitRow, setUnitRow] = useState<number | null>(null);
  const [notesRow, setNotesRow] = useState<number | null>(null);
  const [suggestionRow, setSuggestionRow] = useState<number | null>(null);
  const quantityInputs = useRef(new Map<number, React.ComponentRef<typeof TextInput>>());
  const initialRoute = useRef(route.params);
  const writes = useRef(Promise.resolve());
  const sent = useRef(false);
  useEffect(() => {
    let mounted = true;
    const params = initialRoute.current;
    async function restore() {
      try {
        if (params?.category !== "FOOD" && params?.repeatItems) {
          setItems(params.repeatItems.map((i: Draft) => ({ ...i, quantity: String(i.quantity), unit: units.includes(i.unit) ? i.unit : units[0], notes:i.notes ?? "", brand:i.brand ?? "" })));
          return;
        }
        const currentDraft = await AsyncStorage.getItem(storageKey);
        const raw = currentDraft ?? await AsyncStorage.getItem(legacyStorageKey);
        if (!raw || !mounted) return;
        const draft = JSON.parse(raw);
        if (!Array.isArray(draft.items) || !draft.items.length || draft.category !== category) return;
        setItems(draft.items);
        const savedRange = draft.rangeMeters ?? Math.round(draft.radiusKm * 1000);
        if (Number.isInteger(savedRange) && savedRange > 0 && savedRange <= MAX_SHOP_RANGE_METERS) {
          setRangeMeters(params?.rangeMeters ?? savedRange);
        }
        setRestoredStores(draft.storeIds ?? []);
        if (!currentDraft) {
          await AsyncStorage.setItem(storageKey, raw);
          await AsyncStorage.removeItem(legacyStorageKey);
        }
      } finally { if (mounted) setLoaded(true); }
    }
    restore().catch(()=>{ if(mounted) setError("Couldn’t restore your saved list."); });
    return () => { mounted = false; };
  }, [legacyStorageKey, storageKey]);
  useEffect(() => {
    if (!loaded || sent.current) return;
    const snapshot = JSON.stringify({ items, category, rangeMeters, storeIds });
    writes.current = writes.current.then(()=>AsyncStorage.setItem(storageKey,snapshot)).catch(()=>setError("Couldn’t save the draft on this device."));
  }, [items, rangeMeters, storeIds, loaded, storageKey]);

  const valid = loaded && !!coords && items.some((item) => item.productName.trim());

  function update(index: number, patch: Partial<Draft>) {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  }

  function finishName(index: number, suggestion?: string) {
    if (suggestion) update(index, { productName: suggestion });
    setSuggestionRow(null);
    quantityInputs.current.get(index)?.focus();
  }

  async function submit() {
    if (!coords) return;
    const invalid = items.findIndex((item) => !item.productName.trim() ||
      !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0);
    if (invalid !== -1) {
      setError(`Enter a name and a positive quantity for item ${invalid + 1}, or remove it.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    const payloadItems = items.map((i) => ({
        productName: i.productName.trim(),
        quantity: Number(i.quantity),
        unit: i.unit,
        brand: i.brand.trim() || null,
        notes: i.notes.trim() || null,
      }));

    try {
      const res = await BasketApi.create(
        targeted
          ? {
              category,
              targetMode: "SELECTED_STORES",
              basketLatitude: coords.latitude,
              basketLongitude: coords.longitude,
              items: payloadItems,
              storeIds,
            }
          : {
              category,
              targetMode: "NEARBY",
              searchRadiusMeters: rangeMeters,
              basketLatitude: coords.latitude,
              basketLongitude: coords.longitude,
              items: payloadItems,
            }
      );
      sent.current = true;
      await writes.current;
      await AsyncStorage.removeItem(storageKey).catch(()=>{});
      toast(targeted ? "Sent to your selected shops" : "Sent to nearby shops", "positive");
      nav.replace("BasketDetail", { basketId: res.basketId });
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.fieldErrors[0]?.message ?? e.message
          : "Couldn't send your list. Try again."
      );
      setSubmitting(false);
    }
  }

  const count = items.filter(item => item.productName.trim()).length;
  const targetShop = route.params?.targetShop as { id: string; name: string } | undefined;
  const namedShop = storeIds.length === 1 && targetShop?.id === storeIds[0] ? targetShop.name : undefined;
  const audience = namedShop ?? (targeted ? `${storeIds.length} ${storeIds.length === 1 ? "shop" : "shops"}` : "nearby shops");
  const suggestions = suggestionRow === null
    ? []
    : grocerySuggestions(items[suggestionRow]?.productName ?? "");
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
      <AppBar title="Build a basket" subtitle="Groceries" onBack={() => nav.goBack()} />
      <ScrollView automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled" contentContainerStyle={[contentWidth.column, styles.content]}>
        <Text variant="h2" accessibilityRole="header">Items</Text>
        <Card>
          {items.map((item,index)=><View key={index} style={styles.item}>
            <View style={styles.row}>
              <View style={styles.name}>
                <TextField label="Item name" accessibilityLabel={`Item ${index + 1} name`}
                  placeholder="e.g. Amul milk" value={item.productName} returnKeyType="next"
                  autoCorrect={false} submitBehavior="submit"
                  onFocus={() => setSuggestionRow(index)}
                  onChangeText={(productName) => { update(index, { productName }); setSuggestionRow(index); }}
                  onSubmitEditing={() => finishName(index)} />
              </View>
              <View style={styles.quantity}>
                <TextField ref={(input) => {
                  if (input) quantityInputs.current.set(index, input);
                  else quantityInputs.current.delete(index);
                }} accessibilityLabel={`Item ${index + 1} quantity`} label="Qty"
                  value={item.quantity} keyboardType="decimal-pad"
                  onChangeText={(value) => {
                    setSuggestionRow(null);
                    update(index, { quantity: value.replace(/[^0-9.]/g, "") });
                  }} />
              </View>
            </View>
            {suggestionRow === index && suggestions.length > 0 && (
              <View style={styles.suggestions}>
                <Text variant="bodySm" color={color.neutral.inkMuted} style={styles.suggestionLabel}>Suggestions</Text>
                {suggestions.map((name) => (
                  <Pressable accessibilityRole="button" key={name}
                    style={({ pressed }) => [styles.suggestion, pressed && styles.selected]}
                    onPress={() => finishName(index, name)}>
                    <Text variant="bodySm" weight="semibold" color={color.brand[700]}>{name}</Text>
                  </Pressable>
                ))}
                <Pressable accessibilityRole="button" style={styles.suggestion} onPress={() => finishName(index)}>
                  <Text variant="bodySm">Use “{item.productName.trim()}”</Text>
                </Pressable>
              </View>
            )}
            <Button fullWidth={false} variant="ghost" label={`Unit: ${unitLabel(item.unit)}`}
              onPress={() => { setSuggestionRow(null); setUnitRow(unitRow === index ? null : index); }} />
            {unitRow === index && <View style={styles.wrap}>
              {units.map(unit => <Pressable accessibilityRole="button" accessibilityState={{ selected: item.unit === unit }}
                key={unit} onPress={() => { update(index, { unit }); setUnitRow(null); }}
                style={[styles.unit, item.unit === unit && styles.selected]}><Text variant="bodySm">{unitLabel(unit)}</Text></Pressable>)}
            </View>}
            <View style={styles.row}>
              <Pressable accessibilityRole="button" onPress={()=>{setSuggestionRow(null);setNotesRow(notesRow===index?null:index);}} style={styles.link}><Text variant="bodySm" color={color.brand[600]}>{item.notes ? "Edit note" : "Add note"}</Text></Pressable>
              {items.length>1 && <Pressable accessibilityRole="button" onPress={()=>{setSuggestionRow(null);setItems(prev=>prev.filter((_,i)=>i!==index));setNotesRow(null);setUnitRow(null);}} style={styles.link}><Text variant="bodySm">Remove</Text></Pressable>}
            </View>
            {notesRow===index && <TextField label="Item notes" value={item.notes} onChangeText={notes=>update(index,{notes})} placeholder="Brand or other instructions"/>}
          </View>)}
          <Button label="Add another item" variant="secondary" onPress={()=>{setSuggestionRow(null);setItems(prev=>[...prev,emptyDraft()]);}}/>
        </Card>
        <Text variant="h2" accessibilityRole="header">Pickup area</Text>
        <Card>
          {coords && <Text>{[coords.label, coords.address].filter(Boolean).join(" · ") || "Address unavailable"}</Text>}
          <Button variant="secondary" label={coords ? "Change location" : "Choose location"} onPress={open}/>
          <Text variant="caption">{targeted ? "Selected shops" : "Search radius"}</Text>
          {!targeted && <ShopRangePicker meters={rangeMeters} onChange={setRangeMeters} />}
          <Button variant="ghost" label={targeted ? `Change ${storeIds.length} selected ${storeIds.length === 1 ? "shop" : "shops"}` : "Pick shops instead"} onPress={()=>nav.navigate("PickShops",{selected:storeIds,category,editingBasket:true,rangeMeters})}/>
          {targeted && <Button variant="ghost" label="Use nearby shops instead" onPress={()=>{setRestoredStores([]);nav.setParams({storeIds:[]});}}/>}
        </Card>
      </ScrollView>
      <View style={[styles.footer,contentWidth.column,{paddingBottom:Math.max(insets.bottom,10)}]}>
        {error && <Text variant="bodySm" accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text>}
        <Button variant="basket" label={`Send ${count} ${count===1?"item":"items"} to ${audience}`} onPress={submit} loading={submitting} disabled={!valid}/>
      </View>
    </KeyboardAvoidingView>
  );
}
const styles = StyleSheet.create({
  flex:{flex:1},
  content:{paddingHorizontal:spacing.md,paddingVertical:12,gap:12},
  item:{gap:3,paddingVertical:8,borderBottomWidth:1,borderColor:color.neutral.border},
  row:{flexDirection:"row",alignItems:"center",gap:8},
  wrap:{flexDirection:"row",flexWrap:"wrap",gap:6},
  name:{flex:1,minWidth:0},quantity:{width:72},
  suggestions:{marginTop:spacing.xxs,backgroundColor:color.neutral.background,borderRadius:radius.sm},
  suggestionLabel:{paddingHorizontal:spacing.sm,paddingTop:spacing.xs},
  suggestion:{minHeight:44,justifyContent:"center",paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:color.neutral.border},
  unit:{paddingHorizontal:10,minHeight:44,justifyContent:"center",borderRadius:radius.md},
  selected:{backgroundColor:color.brand[100]},
  link:{minHeight:44,justifyContent:"center",paddingHorizontal:4},
  footer:{paddingHorizontal:spacing.md,paddingTop:8,gap:4,borderTopWidth:1,borderColor:color.neutral.border,backgroundColor:frost.header}
});
