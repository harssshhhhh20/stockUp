import { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import { AnimatedQuantity } from "../../components/AnimatedQuantity";
import { AppBar } from "../../components/AppBar";
import { BasketItemFields, BasketUnitButton, BasketUnitOptions, basketUnits, type BasketItemDraft } from "../../components/BasketItemFields";
import { Button } from "../../components/Button";
import { CustomerIcon } from "../../components/CustomerUI";
import { ShopperSheet } from "../../components/DiscoveryFilters";
import { QuantityStepper } from "../../components/QuantityStepper";
import { ShopRangePicker } from "../../components/ShopRangePicker";
import { TabIcon } from "../../components/TabIcon";
import { Text } from "../../components/Text";
import { useToast } from "../../components/Toast";
import { BasketApi } from "../../api/endpoints";
import { ApiError } from "../../api/client";
import { isShopRangeMeters } from "../../lib/shopRange";
import { useAuth } from "../../state/AuthContext";
import { useShoppingArea } from "../../state/ShoppingArea";
import { freshMarket } from "../../theme/customerHome";
import { contentWidth } from "../../theme/layoutStyles";
import { animateLayout, useMotionEnabled } from "../../theme/motion";
import { color, radius, spacing } from "../../theme/tokens";

type Draft = BasketItemDraft;
type Line = { id: number; item: Draft };
type ItemEditor = { id?: number; item: Draft };
const category = "GROCERY";
const EMPTY_STORES: string[] = [];
const emptyDraft = (): Draft => ({ productName: "", quantity: "1", unit: basketUnits[0], brand: "", notes: "" });

function normalize(item: Partial<Draft>): Draft {
  return {
    productName: item.productName ?? "",
    quantity: String(item.quantity ?? "1"),
    unit: item.unit && basketUnits.includes(item.unit) ? item.unit : basketUnits[0],
    brand: item.brand ?? "",
    notes: item.notes ?? "",
  };
}

function isValid(item: Draft) {
  const quantity = Number(item.quantity);
  return !!item.productName.trim() && Number.isFinite(quantity) && quantity > 0;
}

export function CreateBasketScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const toast = useToast();
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const motion = useMotionEnabled();
  const compactRows = width < 370 || fontScale > 1.25;
  const legacyStorageKey = "stockup.basketDraft." + (profile?.id ?? profile?.email);
  const storageKey = legacyStorageKey + ".groceries";
  const [restoredStores, setRestoredStores] = useState<string[]>(EMPTY_STORES);
  const storeIds: string[] = route.params?.storeIds ?? restoredStores;
  const targeted = storeIds.length > 0;
  const { coords, open, rangeMeters: shoppingRange } = useShoppingArea();
  const areaKey = coords ? `${coords.latitude},${coords.longitude}` : null;
  const previousArea = useRef(areaKey);

  const [lines, setLines] = useState<Line[]>([]);
  const [firstItem, setFirstItem] = useState(emptyDraft);
  const [editor, setEditor] = useState<ItemEditor | null>(null);
  const [unitId, setUnitId] = useState<number | null>(null);
  const [itemInvalid, setItemInvalid] = useState(false);
  const [basketRange, setBasketRange] = useState<number | null>(
    isShopRangeMeters(route.params?.rangeMeters) ? route.params.rangeMeters : null,
  );
  const rangeMeters = basketRange ?? shoppingRange;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const nextId = useRef(0);
  const initialRoute = useRef(route.params);
  const writes = useRef(Promise.resolve());
  const sent = useRef(false);
  const requestInProgress = useRef(false);

  useEffect(() => {
    if (previousArea.current && areaKey && previousArea.current !== areaKey) {
      setRestoredStores([]);
      nav.setParams({ storeIds: [] });
    }
    previousArea.current = areaKey;
  }, [areaKey, nav]);

  useEffect(() => {
    let mounted = true;
    const params = initialRoute.current;
    function restoreLines(items: Draft[]) {
      setLines(items.filter(item => !!item.productName.trim()).map(item => ({ id: nextId.current++, item })));
    }
    async function restore() {
      try {
        if (params?.category !== "FOOD" && Array.isArray(params?.repeatItems)) {
          restoreLines(params.repeatItems.map(normalize));
          return;
        }
        const currentDraft = await AsyncStorage.getItem(storageKey);
        const raw = currentDraft ?? await AsyncStorage.getItem(legacyStorageKey);
        if (!raw || !mounted) return;
        const draft = JSON.parse(raw);
        if (!Array.isArray(draft.items) || draft.category !== category) return;
        const items: Draft[] = draft.items.map(normalize);
        restoreLines(items);
        const incomplete = draft.pendingItem ?? items.find(item => !item.productName.trim());
        if (incomplete) setFirstItem(normalize(incomplete));
        const savedRange = draft.rangeMeters ?? Math.round(draft.radiusKm * 1000);
        if (!isShopRangeMeters(params?.rangeMeters) && isShopRangeMeters(savedRange)) {
          setBasketRange(savedRange);
        }
        setRestoredStores(draft.storeIds ?? []);
        if (!currentDraft) {
          await AsyncStorage.setItem(storageKey, raw);
          await AsyncStorage.removeItem(legacyStorageKey);
        }
      } finally {
        if (mounted) setLoaded(true);
      }
    }
    void restore().catch(() => { if (mounted) setError("Couldn’t restore your saved list."); });
    return () => { mounted = false; };
  }, [legacyStorageKey, storageKey]);

  useEffect(() => {
    if (!loaded || sent.current) return;
    const snapshot = JSON.stringify({ items: lines.map(line => line.item), pendingItem: firstItem, category, rangeMeters: basketRange, storeIds });
    writes.current = writes.current.then(() => AsyncStorage.setItem(storageKey, snapshot))
      .catch(() => setError("Couldn’t save the draft on this device."));
  }, [firstItem, lines, basketRange, storeIds, loaded, storageKey]);

  function updateItem(id: number, patch: Partial<Draft>) {
    setLines(previous => previous.map(line => line.id === id ? { ...line, item: { ...line.item, ...patch } } : line));
  }

  function showEditor(value: ItemEditor) {
    Keyboard.dismiss();
    setItemInvalid(false);
    setEditor(value);
  }

  function closeEditor() {
    Keyboard.dismiss();
    setItemInvalid(false);
    setEditor(null);
  }

  function commitItem(value: ItemEditor) {
    if (!loaded || submitting) return;
    if (!isValid(value.item)) {
      setItemInvalid(true);
      return;
    }
    const item = { ...value.item, productName: value.item.productName.trim() };
    animateLayout(motion);
    if (value.id === undefined) {
      const id = nextId.current++;
      setLines(previous => [...previous, { id, item }]);
      setFirstItem(emptyDraft());
    } else {
      updateItem(value.id, item);
    }
    closeEditor();
  }

  function removeItem(id: number) {
    animateLayout(motion);
    setLines(previous => previous.filter(line => line.id !== id));
    closeEditor();
  }

  function pickShops() {
    if (!loaded || rangeMeters == null) return;
    Keyboard.dismiss();
    nav.navigate("PickShops", { selected: storeIds, category, editingBasket: true, rangeMeters: basketRange ?? undefined });
  }

  async function submit() {
    if (!coords || !loaded || rangeMeters == null || !lines.length || requestInProgress.current) return;
    const invalid = lines.findIndex(({ item }) => !isValid(item));
    if (invalid !== -1) {
      setError(`Enter a name and a positive quantity for item ${invalid + 1}, or remove it.`);
      return;
    }
    Keyboard.dismiss();
    requestInProgress.current = true;
    setSubmitting(true);
    setError(null);
    const items = lines.map(({ item }) => ({
      productName: item.productName.trim(),
      quantity: Number(item.quantity),
      unit: item.unit,
      brand: item.brand.trim() || null,
      notes: item.notes.trim() || null,
    }));
    const basket = { category, basketLatitude: coords.latitude, basketLongitude: coords.longitude, items } as const;

    try {
      const res = await BasketApi.create(targeted
        ? { ...basket, targetMode: "SELECTED_STORES", storeIds }
        : { ...basket, targetMode: "NEARBY", searchRadiusMeters: rangeMeters });
      sent.current = true;
      await writes.current;
      await AsyncStorage.removeItem(storageKey).catch(() => {});
      toast(targeted ? "Sent to your selected shops" : "Sent to nearby shops", "positive");
      nav.replace("BasketDetail", { basketId: res.basketId });
    } catch (e) {
      setError(e instanceof ApiError ? e.fieldErrors[0]?.message ?? e.message : "Couldn't send your list. Try again.");
      requestInProgress.current = false;
      setSubmitting(false);
    }
  }

  const count = lines.length;
  const itemCountLabel = count === 1 ? "item" : "items";
  const valid = loaded && !!coords && count > 0;
  const targetShop = route.params?.targetShop as { id: string; name: string } | undefined;
  const namedShop = storeIds.length === 1 && targetShop?.id === storeIds[0] ? targetShop.name : undefined;
  const audience = namedShop ?? (targeted ? `${storeIds.length} selected ${storeIds.length === 1 ? "shop" : "shops"}` : "nearby shops");
  const pickupLabel = coords?.label && !coords.address.toLowerCase().includes(coords.label.toLowerCase()) ? coords.label : undefined;
  const activeUnit = lines.find(line => line.id === unitId);
  const editorNumber = editor?.id == null ? count + 1 : lines.findIndex(line => line.id === editor.id) + 1;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.screen}>
      <AppBar title="Build a basket" subtitle="Groceries" plain onBack={() => nav.goBack()} />
      <ScrollView automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled" contentContainerStyle={[contentWidth.column, styles.content]}>
        <View style={styles.section}>
          <Text variant="h2" accessibilityRole="header">{count ? `Basket items · ${count}` : "Basket items"}</Text>
          {count === 0 ? <>
            <BasketItemFields item={firstItem} itemNumber={1} invalid={itemInvalid} disabled={!loaded}
              onChange={patch => setFirstItem(previous => ({ ...previous, ...patch }))} />
            <Button label="Add item" disabled={!loaded} onPress={() => commitItem({ item: firstItem })} />
          </> : <>
            <View style={styles.lines}>
              {lines.map(({ id, item }, index) => {
                const details = [item.brand, item.notes].filter(Boolean).join(" · ");
                return <View key={id} style={[styles.line, compactRows && styles.stackedLine]}>
                  <View style={[styles.lineCopy, compactRows && styles.stackedCopy]}>
                    <Text variant="h3">{item.productName}</Text>
                    {!!details && <Text variant="bodySm" color={color.neutral.inkMuted} numberOfLines={2}>{details}</Text>}
                  </View>
                  <View style={styles.lineControls}>
                    <QuantityStepper itemNumber={index + 1} value={item.quantity} compact hideLabel disabled={submitting}
                      onChange={quantity => updateItem(id, { quantity: quantity.replace(/[^0-9.]/g, "") })} />
                    <BasketUnitButton unit={item.unit} disabled={submitting} compact onPress={() => { Keyboard.dismiss(); setUnitId(id); }} />
                    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.productName}`}
                      disabled={submitting} onPress={() => showEditor({ id, item })} style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
                      <CustomerIcon name="edit" size={19} />
                    </Pressable>
                  </View>
                </View>;
              })}
            </View>
            <Pressable accessibilityRole="button" disabled={submitting} onPress={() => showEditor({ item: firstItem })}
              style={({ pressed }) => [styles.addAnother, pressed && styles.pressed]}>
              <CustomerIcon name="plus" size={20} /><Text weight="bold">Add item</Text>
            </Pressable>
          </>}
        </View>

        <View style={styles.section}>
          <Text variant="h2" accessibilityRole="header">Send to</Text>
          <View style={styles.methods} accessibilityRole="radiogroup" accessibilityLabel="Send to">
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: !targeted, disabled: submitting }} aria-checked={!targeted}
              disabled={submitting} onPress={() => { setRestoredStores([]); nav.setParams({ storeIds: [] }); }}
              style={({ pressed }) => [styles.method, !targeted && styles.methodActive, pressed && styles.pressed]}>
              <CustomerIcon name="pin" tint={freshMarket.flame} size={19} />
              <Text variant="bodySm" weight={!targeted ? "bold" : "semibold"} style={styles.methodText}>Nearby shops</Text>
            </Pressable>
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: targeted, disabled: submitting }} aria-checked={targeted}
              disabled={submitting || !loaded || rangeMeters == null} onPress={pickShops} style={({ pressed }) => [styles.method, targeted && styles.methodActive, pressed && styles.pressed]}>
              <TabIcon route="Shops" focused={false} color={freshMarket.ink} />
              <Text variant="bodySm" weight={targeted ? "bold" : "semibold"} style={styles.methodText}>Pick shops</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={coords ? "Change location" : "Choose location"}
            disabled={submitting} onPress={() => { Keyboard.dismiss(); open(); }} style={({ pressed }) => [styles.location, pressed && styles.pressed]}>
            <CustomerIcon name="pin" tint={freshMarket.flame} size={19} />
            <Text variant="bodySm" numberOfLines={2} style={styles.locationText}>
              {coords ? [pickupLabel, coords.address].filter(Boolean).join(" · ") || "Pinned pickup area" : "Choose pickup area"}
            </Text>
            <CustomerIcon name="arrow" size={16} />
          </Pressable>
          {targeted ? <Text variant="bodySm" color={color.neutral.inkMuted}>{audience}</Text> : <>
            <Text variant="bodySm" weight="semibold">Pickup radius</Text>
            <ShopRangePicker meters={loaded ? rangeMeters : null} onChange={setBasketRange} customInSheet />
          </>}
        </View>
      </ScrollView>

      <View style={[styles.footer, contentWidth.column, { paddingBottom: Math.max(insets.bottom, spacing.xs) }]}>
        {error && <Text variant="bodySm" accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text>}
        <View style={[styles.footerRow, fontScale > 1.3 && styles.footerStack]}>
          <View style={styles.count} accessible accessibilityRole="text" accessibilityLabel={`${count} ${itemCountLabel}`}
            accessibilityLiveRegion="polite">
            <AnimatedQuantity value={count} size="body" />
            <Text variant="h3">{itemCountLabel}</Text>
          </View>
          <Button fullWidth={false} style={{ ...(fontScale > 1.3 ? styles.sendStacked : styles.send),
            ...(valid ? undefined : styles.sendDisabled) }}
            label={count ? `Send to ${audience}` : "Send request"} onPress={submit} loading={submitting} disabled={!valid || rangeMeters == null} />
        </View>
      </View>

      {editor && <ShopperSheet title={editor.id === undefined ? "Add item" : "Edit item"} closeIcon onClose={closeEditor}
        footer={<View style={styles.editorFooter}>
          <Button label={editor.id === undefined ? "Add to basket" : "Save changes"} onPress={() => commitItem(editor)} />
        </View>}>
        <BasketItemFields item={editor.item} itemNumber={editorNumber} invalid={itemInvalid} inSheet
          onChange={patch => setEditor(previous => previous ? { ...previous, item: { ...previous.item, ...patch } } : null)} />
        {editor.id !== undefined && <Pressable accessibilityRole="button" style={styles.remove}
          onPress={() => { if (editor.id !== undefined) removeItem(editor.id); }}>
          <CustomerIcon name="trash" size={18} tint={color.status.urgent.strong} />
          <Text variant="bodySm" color={color.status.urgent.strong} weight="semibold">Remove item</Text>
        </Pressable>}
      </ShopperSheet>}
      {activeUnit && <ShopperSheet title="Choose unit" closeIcon onClose={() => setUnitId(null)}>
        <BasketUnitOptions unit={activeUnit.item.unit} onSelect={unit => {
          updateItem(activeUnit.id, { unit });
          setUnitId(null);
        }} />
      </ShopperSheet>}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: freshMarket.background },
  content: { paddingHorizontal: spacing.sm, paddingTop: spacing.xxs, paddingBottom: spacing.md, gap: spacing.xs },
  section: { backgroundColor: freshMarket.surface, borderWidth: 1, borderColor: freshMarket.border,
    borderRadius: radius.lg, padding: spacing.sm, gap: spacing.sm },
  lines: { gap: spacing.xxs },
  line: { flexDirection: "row", alignItems: "center", paddingLeft: spacing.xs, paddingRight: spacing.xxs, paddingVertical: spacing.xxs,
    gap: spacing.xxs, borderWidth: 1, borderColor: freshMarket.border, borderRadius: radius.md },
  stackedLine: { alignItems: "stretch", flexDirection: "column" },
  lineCopy: { flex: 1, minWidth: 0 },
  stackedCopy: { flexGrow: 0, flexShrink: 0, flexBasis: "auto", paddingTop: spacing.xxs },
  lineControls: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.xxs },
  edit: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
  addAnother: { minHeight: 46, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: spacing.xs,
    borderWidth: 1, borderStyle: "dashed", borderColor: color.neutral.borderStrong, borderRadius: radius.md },
  methods: { flexDirection: "row", padding: 3, borderRadius: radius.md, backgroundColor: color.neutral.background },
  method: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: spacing.xxs, padding: spacing.xxs, borderRadius: radius.sm },
  methodActive: { backgroundColor: freshMarket.tint },
  methodText: { flexShrink: 1, textAlign: "center" },
  location: { minHeight: 44, flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.xs, gap: spacing.xs,
    borderWidth: 1, borderColor: freshMarket.border, borderRadius: radius.md },
  locationText: { flex: 1 },
  pressed: { backgroundColor: color.neutral.surfaceMuted },
  footer: { flexShrink: 0, paddingHorizontal: spacing.md, paddingTop: spacing.xs, gap: spacing.xxs,
    borderTopWidth: 1, borderColor: freshMarket.border, backgroundColor: freshMarket.surface,
    borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  footerRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  footerStack: { flexDirection: "column", alignItems: "stretch", gap: spacing.xxs },
  count: { minWidth: "27%", flexDirection: "row", alignItems: "center", gap: spacing.xxs },
  send: { flex: 1, minHeight: 46, paddingHorizontal: spacing.xs },
  sendStacked: { alignSelf: "stretch", minHeight: 46 },
  sendDisabled: { backgroundColor: freshMarket.tint },
  editorFooter: { paddingTop: spacing.lg },
  remove: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.xs },
});
