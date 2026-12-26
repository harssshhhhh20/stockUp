import React, { useCallback, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { freshMarket } from "../theme/customerHome";
import { color, radius, shadow, spacing } from "../theme/tokens";
import { type Coords, type DeviceLocation } from "../state/useLocation";
import type { Place, Places } from "../state/ShoppingArea";
import { readableAddress, samePoint } from "../lib/placeAddress";
import { resolvePickupAddress } from "../lib/resolvePickupAddress";
import { selectionFeedback } from "../lib/interactionFeedback";
import { CustomerIcon } from "./CustomerUI";
import { ShopperSheet } from "./DiscoveryFilters";
import { AddressSkeleton, PlaceIconButton, PlaceSearch, addressLines, type SearchHistory } from "./PlaceSearch";
import { PinMap } from "./PinMap";
import { FadeIn } from "./Motion";
import { Button } from "./Button";
import { Text } from "./Text";
import { TextField } from "./TextField";

type Props = {
  start?: "current" | "search";
  places: Places;
  loading: boolean;
  historyKey: string;
  close: () => void;
  select: (place: Place) => Promise<void>;
  save: (place: Place, previous?: Place) => Promise<void>;
  remove: (place: Place) => Promise<void>;
  requestDevice: () => Promise<DeviceLocation>;
};

const overview = { latitude: 22, longitude: 79 };
const deviceError = {
  denied: "Location access is off. Search for an address or choose on the map.",
  unavailable: "Your device location is unavailable. Check location services or choose an area manually.",
  timeout: "Finding your location took too long. Try again or choose an area manually.",
};
const placeIcon = (label?: string) => label?.toLowerCase() === "home" ? "home" : label?.toLowerCase() === "work" ? "work" : "bookmark";

function useHistory(key: string): SearchHistory {
  const [recent, setRecent] = useState<string[]>([]);
  const current = useRef<string[]>([]);
  const changed = useRef(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then(raw => {
      if (!active || changed.current || !raw) return;
      const entries: unknown = JSON.parse(raw);
      if (Array.isArray(entries)) {
        current.current = entries.filter((value): value is string => typeof value === "string").slice(0, 6);
        setRecent(current.current);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [key]);
  function update(next: string[]) {
    changed.current = true;
    current.current = next;
    setRecent(next);
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  }
  return {
    recent,
    remember: term => update([term, ...current.current.filter(entry => entry.toLowerCase() !== term.toLowerCase())].slice(0, 6)),
    forget: term => update(term ? current.current.filter(entry => entry !== term) : []),
  };
}

export function AreaSheet({ start, places, loading, historyKey, close, select, save, remove, requestDevice }: Props) {
  const history = useHistory(historyKey);
  const [camera, setCamera] = useState<{ target: Place | null } | null>(null);
  const [editing, setEditing] = useState<{ place: Place; previous?: Place } | null>(null);
  const [deleting, setDeleting] = useState<Place | null>(null);
  const [label, setLabel] = useState("");
  const [adding, setAdding] = useState(false);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const action = useRef(0);
  const saving = useRef(false);
  const editingLocation = useRef<{ place: Place; previous?: Place } | null>(null);
  useEffect(() => () => { action.current++; }, []);

  function showMap(target: Place | null) {
    action.current++;
    setLocating(false);
    Keyboard.dismiss();
    setError("");
    setCamera({ target });
  }

  function back() {
    action.current++;
    Keyboard.dismiss();
    setLocating(false);
    setError("");
    setAdding(false);
    setCamera(null);
    if (editingLocation.current) {
      setEditing(editingLocation.current);
      editingLocation.current = null;
    }
  }

  async function locate(useCamera?: (place: Place) => void) {
    if (locating || busy) return;
    const id = ++action.current;
    setLocating(true);
    setError("");
    try {
      const result = await requestDevice();
      if (id !== action.current) return;
      if ("issue" in result) {
        setError(deviceError[result.issue]);
        return;
      }
      const point: Place = { ...result.coords, address: "", source: "gps" };
      if (useCamera) useCamera(point);
      else showMap(point);
    } finally {
      if (id === action.current) setLocating(false);
    }
  }

  const startedWithLocation = useRef(false);
  useEffect(() => {
    if (start === "current" && !startedWithLocation.current) {
      startedWithLocation.current = true;
      void locate();
    }
  }, [start]);

  async function write(operation: () => Promise<void>, onSuccess?: () => void) {
    if (saving.current || loading) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await operation();
      selectionFeedback();
      onSuccess?.();
    } catch {
      setError("Couldn’t update your places. Try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function edit(place: Place, previous?: Place) {
    setLabel(previous?.label ?? "");
    setEditing({ place, previous });
    setCamera(null);
    setAdding(false);
    setError("");
  }

  function choose(place: Place) {
    if (editingLocation.current) {
      setEditing({ place, previous: editingLocation.current.previous });
      editingLocation.current = null;
      setCamera(null);
      setError("");
    } else if (adding) {
      edit(place);
    } else {
      void write(() => select(place));
    }
  }

  function add() {
    if (places.selected?.address) edit(places.selected);
    else { setAdding(true); showMap(places.selected); }
  }

  if (camera) return <PickupMapScreen initial={camera.target} history={history} saved={places.saved}
    locating={locating} busy={busy || loading} error={error}
    onLocate={callback => void locate(callback)} onBack={back} onConfirm={choose}
    confirmLabel={editingLocation.current ? "Use this location" : adding ? "Name this place" : "Confirm pickup area"} />;

  const name = readableAddress(label);
  const duplicated = !!name && places.saved.some(place => place !== editing?.previous && place.label?.toLowerCase() === name.toLowerCase());
  if (editing) return <ShopperSheet title={editing.previous ? "Edit saved place" : "Save a place"}
    closeIcon onClose={() => { if (!busy) { setEditing(null); setError(""); } }}>
    <Text variant="bodySm" color={freshMarket.muted}>{editing.place.address || "Pinned pickup area"}</Text>
    <View style={styles.choices}>
      {["Home", "Work", "Custom"].map(choice => {
        const selected = choice === label || choice === "Custom" && label !== "Home" && label !== "Work";
        return <Pressable key={choice} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => setLabel(choice === "Custom" ? "" : choice)}
          style={[styles.choice, selected && styles.selected]}>
          <CustomerIcon name={placeIcon(choice)} size={17} /><Text variant="bodySm" weight="semibold">{choice}</Text>
        </Pressable>;
      })}
    </View>
    <TextField label="Place name" value={label} onChangeText={setLabel} maxLength={48} placeholder="e.g. Weekend market"
      error={duplicated ? "You already have a saved place with this name." : undefined} />
    {!!error && <Text accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text>}
    <Button label="Save place" loading={busy} disabled={!name || duplicated} onPress={() => {
      void write(() => save({ ...editing.place, label: name }, editing.previous), () => setEditing(null));
    }} />
    <Button label="Choose a different location" variant="ghost" disabled={busy} onPress={() => {
      editingLocation.current = editing;
      setEditing(null);
      showMap(editing.place);
    }} />
  </ShopperSheet>;

  if (deleting) return <ShopperSheet title="Delete saved place?" closeIcon onClose={() => {
    if (!busy) { setDeleting(null); setError(""); }
  }}>
    <Text>{deleting.label || deleting.address || "Saved pickup area"}</Text>
    {!!error && <Text accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text>}
    <Button label="Delete place" variant="danger" loading={busy} onPress={() => void write(() => remove(deleting), () => setDeleting(null))} />
  </ShopperSheet>;

  return <ShopperSheet title="Choose pickup area" closeIcon onClose={() => { if (!busy) close(); }}>
    <PlaceSearch history={history} saved={places.saved} onPick={place => place.source === "search" || !place.address ? showMap(place) : choose(place)}
      enabled={!busy && !loading} />
    <View style={styles.quickActions}>
      <Pressable accessibilityRole="button" accessibilityState={{ busy: locating }} disabled={busy || locating || loading}
        onPress={() => void locate()} style={styles.quick}>
        <CustomerIcon name="locate" /><Text weight="semibold" style={styles.flex}>{locating ? "Finding current location…" : "Use current location"}</Text>
      </Pressable>
      {locating && <AddressSkeleton label="Finding current location" />}
      <Pressable accessibilityRole="button" disabled={busy || loading} onPress={() => showMap(places.selected)} style={styles.quick}>
        <CustomerIcon name="map" /><Text weight="semibold" style={styles.flex}>Choose on map</Text><CustomerIcon name="arrow" size={16} />
      </Pressable>
    </View>
    {!!error && <Text accessibilityLiveRegion="polite" variant="bodySm" color={color.status.urgent.strong}>{error}</Text>}
    {places.selected && <View style={styles.group}>
      <Text variant="bodySm" weight="semibold" color={freshMarket.muted}>Current pickup area</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Adjust current pickup area" onPress={() => showMap(places.selected)}
        style={[styles.placeRow, styles.current]}>
        <CustomerIcon name="pin" />
        <View style={styles.flex}>
          <Text weight="bold">{places.selected.label || addressLines(places.selected.address).primary || "Pinned pickup area"}</Text>
          {!!(places.selected.label ? places.selected.address : addressLines(places.selected.address).supporting) &&
            <Text variant="bodySm" color={freshMarket.muted} numberOfLines={2}>
              {places.selected.label ? places.selected.address : addressLines(places.selected.address).supporting}
            </Text>}
        </View>
        <View style={styles.indicator}><CustomerIcon name="check" size={16} /></View>
      </Pressable>
    </View>}
    <View style={styles.group}>
      <View style={styles.sectionHeader}>
        <Text variant="h3" accessibilityRole="header" style={styles.flex}>Saved places</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Add saved place" disabled={loading || busy} onPress={add} style={styles.add}>
          <CustomerIcon name="plus" size={17} /><Text weight="bold">Add</Text>
        </Pressable>
      </View>
      {loading ? <AddressSkeleton label="Loading saved places" count={2} /> : places.saved.length === 0 ?
        <View style={styles.empty}><CustomerIcon name="bookmark" /><Text variant="bodySm" color={freshMarket.muted}>No saved places yet</Text></View>
        : places.saved.map(place => {
          const selected = samePoint(places.selected, place) && (!places.selected?.label || places.selected.label === place.label);
          const name = place.label || "Saved pickup area";
          return <View key={`${name}:${place.latitude}:${place.longitude}`} style={styles.saved}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected }}
              accessibilityLabel={`Use ${name}`} disabled={busy}
              onPress={() => place.address ? choose(place) : showMap(place)} style={[styles.placeRow, styles.flex]}>
              <CustomerIcon name={placeIcon(place.label)} />
              <View style={styles.flex}><Text weight="bold">{name}</Text>
                <Text variant="bodySm" color={freshMarket.muted} numberOfLines={2}>{place.address || "Pinned pickup area"}</Text>
              </View>
              {selected && <View style={styles.indicator}><CustomerIcon name="check" size={15} /></View>}
            </Pressable>
            <PlaceIconButton icon="edit" label={`Edit ${name}`} disabled={busy} onPress={() => edit(place, place)} />
            <PlaceIconButton icon="trash" label={`Delete ${name}`} disabled={busy} danger onPress={() => setDeleting(place)} />
          </View>;
        })}
    </View>
  </ShopperSheet>;
}

export function ShopLocationPicker({ initial, historyKey, onBack, onConfirm, requestDevice }: {
  initial: Place | null;
  historyKey: string;
  onBack: () => void;
  onConfirm: (place: Place) => void;
  requestDevice: () => Promise<DeviceLocation>;
}) {
  const history = useHistory(historyKey);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  async function locate(callback: (place: Place) => void) {
    if (request.current) return;
    request.current = true;
    setLocating(true);
    setError("");
    try {
      const result = await requestDevice();
      if (!mounted.current) return;
      if ("issue" in result) setError(deviceError[result.issue]);
      else callback({ ...result.coords, address: "", source: "gps" });
    } catch {
      if (mounted.current) setError(deviceError.unavailable);
    } finally {
      request.current = false;
      if (mounted.current) setLocating(false);
    }
  }
  return <PickupMapScreen initial={initial} history={history} saved={[]} locating={locating} busy={false}
    error={error} confirmLabel="Confirm shop location" onBack={onBack} onLocate={locate} onConfirm={onConfirm} />;
}

function PickupMapScreen({ initial, history, saved, locating, busy, error, confirmLabel, onBack, onLocate, onConfirm }: {
  initial: Place | null; history: SearchHistory; saved: Place[]; locating: boolean; busy: boolean; error: string;
  confirmLabel: string; onBack: () => void; onLocate: (callback: (place: Place) => void) => void;
  onConfirm: (place: Place) => void;
}) {
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const [webHeight, setWebHeight] = useState<number>();
  useEffect(() => {
    const viewport = Platform.OS === "web" ? window.visualViewport : undefined;
    if (!viewport) return;
    const update = () => setWebHeight(viewport.height);
    update();
    viewport.addEventListener("resize", update);
    return () => viewport.removeEventListener("resize", update);
  }, []);

  const [target, setTarget] = useState(initial);
  const [place, setPlace] = useState(initial);
  const placeRef = useRef(initial);
  const [ready, setReady] = useState(false);
  const [moving, setMoving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [manual, setManual] = useState(false);
  const [retry, setRetry] = useState(0);
  const request = useRef<AbortController | null>(null);
  const [result, setResult] = useState<{ point: Place; address: string; openStreetMap?: boolean; error?: string }>();
  const lastCameraTarget = useRef(initial);
  const address = place?.address || (result?.point === place ? result.address : "") || "";
  const lookupError = result?.point === place ? result?.error : undefined;
  const lookupPending = !!place && !moving && !manual && !address && result?.point !== place;

  const begin = useCallback(() => {
    request.current?.abort();
    setMoving(true);
  }, []);
  const settle = useCallback((point: Coords) => {
    const previous = placeRef.current;
    const destination = lastCameraTarget.current;
    setMoving(false);
    if (samePoint(previous, point) || (!previous && samePoint(overview, point))) return;
    const next: Place = samePoint(destination, point) && destination ? destination : { ...point, address: "", source: "map" };
    placeRef.current = next;
    setPlace(next);
    setManual(false);
    setResult(undefined);
  }, []);

  useEffect(() => {
    if (!lookupPending || !ready || !place) return;
    const abort = new AbortController();
    request.current = abort;
    const timer = setTimeout(async () => {
      try {
        const resolved = await resolvePickupAddress(place, abort.signal);
        if (!abort.signal.aborted) setResult({ point: place, ...resolved });
      } catch {
        if (!abort.signal.aborted) setResult({ point: place, address: "", error: "Couldn’t look up this address." });
      }
    }, 320);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [lookupPending, ready, place, retry]);

  function reposition(next: Place) {
    const alreadyCentered = samePoint(placeRef.current, next);
    request.current?.abort();
    setExpanded(false);
    setManual(false);
    setResult(undefined);
    placeRef.current = next;
    setPlace(next);
    setMoving(!alreadyCentered);
    lastCameraTarget.current = next;
    setTarget(next);
  }

  const { primary, supporting } = addressLines(address);
  const validAddress = readableAddress(address);
  const keyboardHeight = webHeight && webHeight + 80 < height;
  const panelHeight = fontScale > 1.2 ? 114 : 90;
  return <Modal visible animationType="none" onRequestClose={onBack}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.mapScreen, webHeight ? { maxHeight: webHeight } : null, { paddingTop: insets.top }]}>
      <View style={styles.mapHeader}>
        <PlaceIconButton icon="back" label="Back to pickup areas" disabled={busy} onPress={onBack} />
        <Text variant="h2" accessibilityRole="header" style={styles.flex}>Choose pickup location</Text>
      </View>
      <View style={styles.mapWorkspace}>
        <View style={styles.mapArea} testID="pickup-picker-map">
          <PinMap target={target} moving={moving} onMove={begin} onSettled={settle} onReady={() => setReady(true)} />
          {!ready && <View pointerEvents="none" style={styles.mapLoader}><AddressSkeleton label="Loading pickup map" /></View>}
          <View style={styles.locate} accessibilityLiveRegion="polite">
            {locating && <View style={styles.locateLoader}><AddressSkeleton label="Finding current location" /></View>}
            <PlaceIconButton icon="locate" label="Locate me" disabled={locating || busy} onPress={() => onLocate(reposition)} />
          </View>
        </View>
        <ScrollView style={[styles.mapSearch, expanded && styles.mapSearchExpanded]} contentContainerStyle={styles.containedSearch}
          keyboardShouldPersistTaps="handled">
          <PlaceSearch history={history} saved={saved} onExpand={setExpanded} onPick={reposition} enabled={!busy} />
        </ScrollView>
        {!!error && <View style={styles.mapError}><Text accessibilityLiveRegion="polite" variant="bodySm"
          color={color.status.urgent.strong}>{error}</Text></View>}
      </View>
      <View style={[styles.mapPanel, { paddingBottom: Math.max(spacing.xs, insets.bottom) }]}>
        <ScrollView style={{ maxHeight: keyboardHeight ? 86 : panelHeight }} keyboardShouldPersistTaps="handled">
          <View style={styles.addressPanel}>
            <View style={styles.addressIcon}><CustomerIcon name="pin" /></View>
            <View style={styles.flex} accessibilityLiveRegion="polite">
              {moving || lookupPending ? <AddressSkeleton label={moving ? "Adjusting map pin" : "Finding the address here"} /> :
                manual ? <TextField label="Address or landmark" value={place?.address ?? ""} maxLength={200}
                  onChangeText={value => {
                    const next = placeRef.current ? { ...placeRef.current, address: value } : null;
                    placeRef.current = next;
                    setPlace(next);
                  }} /> :
                  primary ? <FadeIn key={address} from={2}>
                    <Text variant="h3">{primary}</Text>
                    {!!supporting && <Text variant="bodySm" color={freshMarket.muted}>{supporting}</Text>}
                    {(place?.source === "search" || result?.point === place && result?.openStreetMap) &&
                      <Text variant="caption" color={freshMarket.muted} onPress={() => Linking.openURL("https://www.openstreetmap.org/copyright")}>Address © OpenStreetMap contributors</Text>}
                  </FadeIn> :
                    <Text variant="bodySm">{place ? lookupError || "No address found at this pin." : "Move the map or search for an address."}</Text>}
            </View>
          </View>
          {!!place && !moving && !manual && !address && !lookupPending && <View style={styles.addressActions}>
            <Pressable accessibilityRole="button" style={styles.add} onPress={() => { setResult(undefined); setRetry(current => current + 1); }}>
              <Text weight="semibold" variant="bodySm">Retry lookup</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.add} onPress={() => setManual(true)}>
              <Text weight="semibold" variant="bodySm">Enter address</Text>
            </Pressable>
          </View>}
        </ScrollView>
        <Button label={confirmLabel} disabled={!ready || !place || !validAddress || moving || locating || expanded}
          loading={busy} style={styles.confirm} onPress={() => {
            if (place && validAddress) onConfirm({ ...place, address: validAddress });
          }} />
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  group: { gap: spacing.xxs },
  quickActions: { gap: spacing.xs },
  quick: { minHeight: 48, flexDirection: "row", gap: spacing.sm, alignItems: "center", paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs, borderWidth: 1, borderColor: color.neutral.border, borderRadius: radius.md },
  current: { backgroundColor: freshMarket.tint, borderRadius: radius.md, paddingHorizontal: spacing.sm },
  placeRow: { minHeight: 50, flexDirection: "row", gap: spacing.xs, paddingVertical: spacing.xs, alignItems: "center" },
  indicator: { width: 24, height: 24, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: freshMarket.accent },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  add: { minHeight: 44, flexDirection: "row", gap: spacing.xxs, alignItems: "center", paddingHorizontal: spacing.xxs },
  empty: { minHeight: 52, flexDirection: "row", gap: spacing.xs, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.xs,
    backgroundColor: freshMarket.background, borderRadius: radius.md },
  saved: { flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: color.neutral.border },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  choice: { minHeight: 44, flexDirection: "row", gap: spacing.xxs, alignItems: "center", paddingHorizontal: spacing.sm,
    borderWidth: 1, borderColor: color.neutral.border, borderRadius: radius.md },
  selected: { backgroundColor: freshMarket.accent },
  mapScreen: { flex: 1, backgroundColor: freshMarket.background },
  mapHeader: { flexDirection: "row", gap: spacing.xxs, alignItems: "center", paddingHorizontal: spacing.xs, minHeight: 48 },
  mapWorkspace: { flex: 1, minHeight: 0, paddingTop: 58, overflow: "hidden" },
  mapArea: { flex: 1, minHeight: 0, backgroundColor: freshMarket.tint },
  mapLoader: { ...StyleSheet.absoluteFill, justifyContent: "center", paddingHorizontal: spacing.xl, backgroundColor: freshMarket.background },
  locate: { position: "absolute", right: spacing.sm, bottom: spacing.xl, backgroundColor: freshMarket.surface, borderRadius: radius.md,
    flexDirection: "row", alignItems: "center", zIndex: 600, ...shadow.card },
  locateLoader: { width: 96, paddingLeft: spacing.xs },
  mapSearch: { position: "absolute", top: 0, left: 0, right: 0, maxHeight: 58, zIndex: 601 },
  mapSearchExpanded: { maxHeight: "100%", backgroundColor: freshMarket.background, ...shadow.card },
  containedSearch: { paddingHorizontal: spacing.sm, paddingBottom: spacing.xs, gap: spacing.xs },
  mapError: { position: "absolute", bottom: spacing.xs, left: spacing.xs, right: 62, padding: spacing.xs,
    borderRadius: radius.md, backgroundColor: freshMarket.surface, zIndex: 600 },
  mapPanel: { backgroundColor: freshMarket.surface, borderTopWidth: 1, borderColor: color.neutral.border,
    paddingTop: spacing.xs, paddingHorizontal: spacing.sm, gap: spacing.xxs },
  addressPanel: { flexDirection: "row", gap: spacing.xs, alignItems: "flex-start", minHeight: 62 },
  addressIcon: { width: 38, height: 38, borderRadius: radius.md, backgroundColor: freshMarket.tint, justifyContent: "center", alignItems: "center" },
  addressActions: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  confirm: { minHeight: 44, backgroundColor: freshMarket.accent },
});
