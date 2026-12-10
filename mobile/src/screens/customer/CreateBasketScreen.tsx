import React, { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../state/AuthContext";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { BasketApi } from "../../api/endpoints";
import { BasketCategory, BasketItemUnit } from "../../api/types";
import { ApiError } from "../../api/client";
import { color, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { useShoppingArea } from "../../state/ShoppingArea";
import { UNITS_FOR, unitLabel } from "../../lib/units";

type Draft = {
  productName: string;
  quantity: string;
  unit: BasketItemUnit;
  brand: string;
  notes: string;
};

/**
 * A grocery list and a food order ask different questions: "which brand, how
 * many grams" versus "how many plates, how spicy". Each gets its own words,
 * units and audience — food goes only to restaurants, groceries never do.
 */
const COPY: Record<
  BasketCategory,
  {
    tab: string;
    title: string;
    subtitle: string;
    placeholder: string;
    notesPlaceholder: string | null;
    add: string;
    who: string;
    send: string;
    sent: string;
    footnote: string;
    footnoteTargeted: string;
  }
> = {
  GROCERY: {
    tab: "🛒  Groceries",
    title: "New list",
    subtitle: "What do you need?",
    placeholder: "e.g. Amul milk",
    notesPlaceholder: null,
    add: "+  Add another item",
    who: "shops",
    send: "Send to nearby shops",
    sent: "List sent to nearby shops 🎉",
    footnote: "Shops near you get 15 minutes to reply with what they have.",
    footnoteTargeted: "The shops you picked get 15 minutes to reply.",
  },
  FOOD: {
    tab: "🍽️  Food",
    title: "Order food",
    subtitle: "What would you like to eat?",
    placeholder: "e.g. Paneer butter masala",
    notesPlaceholder: "Any instructions? e.g. less spicy, no onion",
    add: "+  Add another dish",
    who: "restaurants",
    send: "Send to nearby restaurants",
    sent: "Order sent to nearby restaurants 🎉",
    footnote: "Restaurants near you get 15 minutes to say what they can make.",
    footnoteTargeted: "The restaurants you picked get 15 minutes to reply.",
  },
};

function emptyDraft(category: BasketCategory): Draft {
  return { productName: "", quantity: "1", unit: UNITS_FOR[category][0], brand: "", notes: "" };
}

export function CreateBasketScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const toast = useToast();
  // Set when the shopper came back from picking specific shops.
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const storageKey = "stockup.basketDraft." + (profile?.id ?? profile?.email);
  const [restoredStores, setRestoredStores] = useState<string[]>([]);
  const storeIds: string[] = route.params?.storeIds ?? restoredStores;
  const targeted = !!storeIds?.length;
  const [category, setCategory] = useState<BasketCategory>(route.params?.category ?? "GROCERY");
  const copy = COPY[category];
  const units = UNITS_FOR[category];
  const { coords, open } = useShoppingArea();
  const areaKey = coords ? `${coords.latitude},${coords.longitude}` : null;
  const previousArea = useRef(areaKey);
  useEffect(() => {
    if (previousArea.current && areaKey && previousArea.current !== areaKey) {
      setRestoredStores([]);
      nav.setParams({ storeIds: [] });
    }
    previousArea.current = areaKey;
  }, [areaKey, nav]);
  const [items, setItems] = useState<Draft[]>(() => [emptyDraft(route.params?.category ?? "GROCERY")]);
  const [radiusKm, setRadiusKm] = useState<number>(route.params?.rangeKm ?? 3);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [notesRow, setNotesRow] = useState<number | null>(null);
  const initialRoute = useRef(route.params);
  const writes = useRef(Promise.resolve());
  const sent = useRef(false);
  useEffect(() => {
    let mounted = true;
    const params = initialRoute.current;
    async function restore() {
      try {
        if (params?.repeatItems) {
          setItems(params.repeatItems.map((i: Draft) => ({ ...i, quantity:String(i.quantity), notes:i.notes ?? "", brand:i.brand ?? "" })));
          return;
        }
        const raw = await AsyncStorage.getItem(storageKey);
        if (!raw || !mounted) return;
        const draft = JSON.parse(raw);
        if (!Array.isArray(draft.items) || !draft.items.length || !(draft.category in COPY)) return;
        if (params?.category && draft.category !== params.category) return;
        setItems(draft.items);
        setCategory(draft.category);
        setRadiusKm(params?.rangeKm ?? draft.radiusKm ?? 3);
        setRestoredStores(draft.storeIds ?? []);
      } finally { if (mounted) setLoaded(true); }
    }
    restore().catch(()=>{ if(mounted) setError("Couldn’t restore your saved list."); });
    return () => { mounted = false; };
  }, [storageKey]);
  useEffect(() => {
    if (!loaded || sent.current) return;
    const snapshot = JSON.stringify({ items, category, radiusKm, storeIds });
    writes.current = writes.current.then(()=>AsyncStorage.setItem(storageKey,snapshot)).catch(()=>setError("Couldn’t save the draft on this device."));
  }, [items, category, radiusKm, storeIds, loaded, storageKey]);

  const valid = loaded && !!coords && items.some((item) => item.productName.trim());

  function switchCategory(next: BasketCategory) {
    if (next === category) return;
    setCategory(next);
    // Keep what was typed; only the units have to change to ones that fit.
    setItems((prev) =>
      prev.map((it) => (UNITS_FOR[next].includes(it.unit) ? it : { ...it, unit: UNITS_FOR[next][0] }))
    );
  }

  function update(index: number, patch: Partial<Draft>) {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));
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
              searchRadiusMeters: radiusKm * 1000,
              basketLatitude: coords.latitude,
              basketLongitude: coords.longitude,
              items: payloadItems,
            }
      );
      sent.current = true;
      await writes.current;
      await AsyncStorage.removeItem(storageKey).catch(()=>{});
      toast(targeted ? `Sent to the ${copy.who} you picked 🎉` : copy.sent, "positive");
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
  const audience = targeted ? `${storeIds.length} ${storeIds.length === 1 ? copy.who.slice(0,-1) : copy.who}` : `nearby ${copy.who}`;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
      <AppBar title={copy.title} onBack={() => nav.goBack()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[contentWidth.column, styles.content]}>
        {!targeted && <View style={styles.row}>{(["GROCERY","FOOD"] as BasketCategory[]).map(c =>
          <Pressable key={c} accessibilityRole="tab" accessibilityState={{selected:c===category}}
            onPress={()=>switchCategory(c)} style={[styles.chip,c===category && styles.selected]}>
            <Text weight="semibold">{COPY[c].tab}</Text>
          </Pressable>)}</View>}
        <Card elevated>
          {items.map((item,index)=><View key={index} style={styles.item}>
            <View style={styles.row}>
              <View style={styles.name}><TextField accessibilityLabel={`Item ${index+1} name`} placeholder={copy.placeholder} value={item.productName} onChangeText={productName=>update(index,{productName})}/></View>
              <View style={styles.quantity}><TextField accessibilityLabel={`Item ${index+1} quantity`} placeholder="Qty" value={item.quantity} keyboardType="decimal-pad"
                onChangeText={t=>update(index,{quantity:t.replace(category==="FOOD"?/[^0-9]/g:/[^0-9.]/g,"")})}/></View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.units}>
              {units.map(unit=><Pressable accessibilityRole="button" accessibilityState={{selected:item.unit===unit}} key={unit} onPress={()=>update(index,{unit})} style={[styles.unit,item.unit===unit && styles.selected]}><Text variant="bodySm">{unitLabel(unit)}</Text></Pressable>)}
            </ScrollView>
            <View style={styles.row}>
              <Pressable accessibilityRole="button" onPress={()=>setNotesRow(notesRow===index?null:index)} style={styles.link}><Text variant="bodySm" color={color.brand[600]}>{item.notes ? "Edit note" : "Add note"}</Text></Pressable>
              {items.length>1 && <Pressable accessibilityRole="button" onPress={()=>{setItems(prev=>prev.filter((_,i)=>i!==index));setNotesRow(null);}} style={styles.link}><Text variant="bodySm">Remove</Text></Pressable>}
            </View>
            {notesRow===index && <TextField label="Item notes" value={item.notes} onChangeText={notes=>update(index,{notes})} placeholder={copy.notesPlaceholder ?? "Brand or other instructions"}/>}
          </View>)}
          <Button label={copy.add} variant="secondary" onPress={()=>setItems(prev=>[...prev,emptyDraft(category)])}/>
        </Card>
        <Card elevated>
          <Text variant="caption">Pickup area</Text>
          {coords && <Text numberOfLines={2}>{[coords.label, coords.address].filter(Boolean).join(" · ")}</Text>}
          <Button variant="secondary" label={coords ? "Change location" : "Choose location"} onPress={open}/>
          <Text variant="caption">{targeted ? "Selected shops" : "Search radius"}</Text>
          {!targeted && <View style={styles.wrap}>{[1,3,5,10].map(km=><Pressable accessibilityRole="button" key={km} onPress={()=>setRadiusKm(km)} style={[styles.chip,km===radiusKm && styles.selected]}><Text>{km} km</Text></Pressable>)}</View>}
          <Button variant="ghost" label={targeted ? `Change ${storeIds.length} selected ${copy.who}` : `Pick ${copy.who} instead`} onPress={()=>nav.navigate("PickShops",{selected:storeIds,category,editingBasket:true,rangeKm:radiusKm})}/>
          {targeted && <Button variant="ghost" label="Use nearby shops instead" onPress={()=>{setRestoredStores([]);nav.setParams({storeIds:[]});}}/>}
        </Card>
      </ScrollView>
      <View style={[styles.footer,contentWidth.column,{paddingBottom:Math.max(insets.bottom,10)}]}>
        {error && <Text variant="bodySm" accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text>}
        <Button label={`Send ${count} ${count===1?"item":"items"} to ${audience}`} onPress={submit} loading={submitting} disabled={!valid}/>
      </View>
    </KeyboardAvoidingView>
  );
}
const styles = StyleSheet.create({
  flex:{flex:1,backgroundColor:color.neutral.background},
  content:{paddingHorizontal:spacing.md,paddingVertical:12,gap:12},
  item:{gap:3,paddingVertical:8,borderBottomWidth:1,borderColor:color.neutral.border},
  row:{flexDirection:"row",alignItems:"center",gap:8},
  wrap:{flexDirection:"row",flexWrap:"wrap",gap:6},
  name:{flex:1,minWidth:0},quantity:{width:72},
  units:{gap:5},unit:{paddingHorizontal:10,minHeight:44,justifyContent:"center",borderRadius:radius.md},
  selected:{backgroundColor:color.brand[100]},chip:{minHeight:44,paddingHorizontal:12,justifyContent:"center",borderRadius:radius.md},
  link:{minHeight:44,justifyContent:"center",paddingHorizontal:4},
  footer:{paddingHorizontal:spacing.md,paddingTop:8,gap:4,borderTopWidth:1,borderColor:color.neutral.border,backgroundColor:color.neutral.surface}
});
