import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "./Button";
import { Text } from "./Text";
import { TextField } from "./TextField";
import { PinMap } from "./PinMap";
import { FrostedBackdrop } from "./FrostedScreen";
import { devicePositionIfAllowed, type Coords } from "../state/useLocation";
import type { Place } from "../state/ShoppingArea";
import { api } from "../api/client";
import { distanceFrom, readableAddress, samePoint } from "../lib/placeAddress";
import { resolvePickupAddress } from "../lib/resolvePickupAddress";
import { color, frost, radius, spacing } from "../theme/tokens";
import { useMotionEnabled } from "../theme/motion";

type Props = {
  places: { selected: Place | null; saved: Place[] };
  close: () => void;
  select: (place: Place, save: boolean, previousLabel?: string) => Promise<void>;
  remove: (place: Place) => Promise<void>;
  requestDevice: () => Promise<Coords | null>;
};

export function AreaSheet({ places, select, remove, requestDevice, close }: Props) {
  const insets = useSafeAreaInsets();
  const motion = useMotionEnabled();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [managing, setManaging] = useState(false);
  const [device, setDevice] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [map, setMap] = useState<{ start: Coords | null; version: number } | null>(null);
  const [editing, setEditing] = useState<Place | null>(null);
  const [candidate, setCandidate] = useState<Place | null>(null);
  const [moving, setMoving] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [manual, setManual] = useState(false);
  const [label, setLabel] = useState("");
  const [retry, setRetry] = useState(0);
  const actionId = useRef(0);
  const mapVersion = useRef(0);
  const addressId = useRef(0);
  const candidateRef = useRef(candidate);
  candidateRef.current = candidate;
  const mapOpen = map != null;
  const needsAddress = candidate != null && !candidate.address;

  useEffect(() => {
    let active = true;
    devicePositionIfAllowed().then(position => {
      if (active && position) setDevice(previous => previous ?? position);
    }).catch(() => {});
    return () => { active = false; actionId.current++; addressId.current++; };
  }, []);

  useEffect(() => {
    if (!mapOpen || moving || manual || !candidate || !needsAddress || Platform.OS === "web") return;
    const point = candidate;
    const id = ++addressId.current;
    setResolving(true);
    const timer = setTimeout(async () => {
      const address = await resolvePickupAddress(point);
      if (addressId.current !== id) return;
      if (address) setCandidate(previous => previous && samePoint(point, previous) && !previous.address
        ? { ...previous, address } : previous);
      setResolving(false);
    }, 350);
    return () => { clearTimeout(timer); addressId.current++; };
  }, [candidate, manual, mapOpen, moving, needsAddress, retry]);

  function startMap(place: Place | null, existing: Place | null = null) {
    addressId.current++;
    setEditing(existing);
    setCandidate(place);
    setLabel(existing?.label ?? "");
    setMoving(false);
    setManual(false);
    setResolving(!!place && !place.address && Platform.OS !== "web");
    setError("");
    setMap({ start: place, version: ++mapVersion.current });
  }

  const beginMove = useCallback(() => {
    addressId.current++;
    setMoving(true);
  }, []);

  const settle = useCallback((point: Coords) => {
    setMoving(false);
    if (samePoint(candidateRef.current, point)) return;
    if (!candidateRef.current && samePoint(point, { latitude: 22, longitude: 79 })) return;
    setManual(false);
    setCandidate({ ...point, address: "", source: "map" });
    setError("");
  }, []);

  function backToPlaces() {
    actionId.current++;
    addressId.current++;
    setMap(null);
    setLocating(false);
    setBusy(false);
    setError("");
  }

  async function search() {
    if (busy || query.trim().length < 3) return;
    const id = ++actionId.current;
    setBusy(true);
    setError("");
    setResults(null);
    try {
      const rows = await api.get<{ display_name: string; lat: number; lon: number }[]>("/api/v1/places", { query: query.trim() });
      if (id === actionId.current) {
        setResults(rows.flatMap(row => {
          const address = readableAddress(row.display_name);
          const latitude = Number(row.lat);
          const longitude = Number(row.lon);
          return address && Number.isFinite(latitude) && Number.isFinite(longitude)
            ? [{ address, latitude, longitude, source: "search" as const }] : [];
        }));
      }
    } catch {
      if (id === actionId.current) setError("Couldn’t search places. Try again or choose on the map.");
    } finally {
      if (id === actionId.current) setBusy(false);
    }
  }

  async function locate(useOnMap: boolean) {
    if (locating || busy) return;
    const id = ++actionId.current;
    setLocating(true);
    setError("");
    try {
      const point = await requestDevice();
      if (id !== actionId.current) return;
      if (!point) {
        setError("Couldn’t get your location. Check location access or choose an area manually.");
        return;
      }
      setDevice(point);
      if (useOnMap) {
        const place: Place = { ...point, address: "", source: "gps" };
        const previousLabel = label;
        startMap(place, editing);
        if (mapOpen) setLabel(previousLabel);
      }
    } catch {
      if (id === actionId.current) setError("Couldn’t get your location. Try again.");
    } finally {
      if (id === actionId.current) setLocating(false);
    }
  }

  async function confirm(place: Place, save: boolean) {
    if (busy || moving || locating) return;
    setBusy(true);
    setError("");
    try {
      await select(place, save, editing?.label);
    } catch {
      setError("Couldn’t save this location. Please try again.");
      setBusy(false);
    }
  }

  function useSaved(place: Place) {
    if (place.address) {
      void confirm(place, false);
    } else {
      startMap(place, place);
    }
  }

  const address = readableAddress(candidate?.address);
  const validLabel = readableAddress(label);
  const canConfirm = !!candidate && !moving && !locating && (!!address || (!!editing && samePoint(editing, candidate)))
    && (!label.trim() || !!validLabel) && (!editing?.label || !!validLabel);

  if (map) {
    return <Modal visible onRequestClose={backToPlaces} transparent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.mapScreen, { paddingTop: insets.top }]}>
        <FrostedBackdrop />
        <View style={styles.header}>
          <Text variant="h2" accessibilityRole="header" style={styles.heading}>Choose on map</Text>
          <Button label="Back" variant="ghost" fullWidth={false} onPress={backToPlaces} />
        </View>
        <View style={styles.mapArea}>
          <PinMap key={map.version} start={map.start} onMove={beginMove} onSettled={settle} />
          <View style={styles.locate}>
            <Button label={locating ? "Finding you…" : "Locate me"} variant="secondary" fullWidth={false}
              onPress={() => locate(true)} disabled={locating || busy} />
          </View>
        </View>
        <View style={styles.mapPanel}>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.panelScroll} contentContainerStyle={styles.content}>
            <Text variant="bodySm" color={color.neutral.inkMuted}>Move the map to position the pin.</Text>
            <Text variant="h3" accessibilityLiveRegion={manual ? "none" : "polite"}>
              {moving ? "Adjusting pickup area…" : address || (candidate ? resolving ? "Finding address…" : "Address unavailable" : "Position the pin to choose an area")}
            </Text>
            {!!candidate && !moving && (manual || (!address && !resolving)) && <>
              <TextField label="Enter address or landmark" value={candidate.address}
                placeholder="e.g. Main market, Vaishali Nagar" maxLength={200}
                error={candidate.address.trim() && !address ? "Enter a street, area, or landmark." : undefined}
                onChangeText={value => {
                  addressId.current++;
                  setManual(true);
                  setResolving(false);
                  setCandidate(previous => previous ? { ...previous, address: value } : null);
                }} />
              {Platform.OS !== "web" && !resolving && !candidate.address && (
                <Button variant="ghost" label="Retry address lookup" fullWidth={false}
                  onPress={() => { setManual(false); setResolving(true); setRetry(previous => previous + 1); }} />
              )}
            </>}
            {resolving && !moving && <Button variant="ghost" label="Enter address manually" fullWidth={false}
              onPress={() => { addressId.current++; setManual(true); setResolving(false); }} />}
            {!!candidate && !moving && <>
              <TextField label={editing?.label ? "Place name" : "Save as (optional)"} placeholder="Home, Work, or a custom name"
                maxLength={48} error={label.trim() && !validLabel ? "Use a place name like Home or Work." : undefined}
                value={label} onChangeText={setLabel} />
              <View style={styles.labelChoices}>
                {["Home", "Work"].map(value => <Button key={value} fullWidth={false}
                  variant={label === value ? "primary" : "secondary"} label={value} onPress={() => setLabel(value)} />)}
              </View>
            </>}
            {!!error && <Text accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text>}
          </ScrollView>
          <View style={[styles.mapFooter, { paddingBottom: Math.max(insets.bottom, spacing.xs) }]}>
            <Button variant="basket" label={validLabel ? "Save and use pickup area" : "Use this pickup area"}
              loading={busy} disabled={!canConfirm} onPress={() => {
                if (candidate && canConfirm) void confirm({ ...candidate, address, label: validLabel || undefined }, !!validLabel);
              }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>;
  }

  return <Modal visible transparent animationType={motion ? "slide" : "none"} onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.overlay, { paddingTop: insets.top + spacing.sm }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss location options" style={styles.dismiss} onPress={close} />
      <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(spacing.sm, insets.bottom) }]}>
        <FrostedBackdrop />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.headerRow}>
            <Text variant="h2" accessibilityRole="header" style={styles.heading}>Choose pickup area</Text>
            <Button label="Close" variant="ghost" fullWidth={false} onPress={close} />
          </View>
          {places.selected && <View style={styles.active}>
            <Text variant="bodySm" weight="semibold" color={color.brand[700]}>Current pickup area</Text>
            <Text variant="h3">{places.selected.label || places.selected.address || "Pinned pickup area"}</Text>
            {!!places.selected.label && !!places.selected.address && <Text variant="bodySm" color={color.neutral.inkMuted}>{places.selected.address}</Text>}
            {!places.selected.address && <Button label="Update pinned address" variant="ghost" fullWidth={false}
              onPress={() => startMap(places.selected, places.selected)} disabled={busy || locating} />}
          </View>}

          <View style={styles.headerRow}>
            <Text variant="h3" accessibilityRole="header" style={styles.heading}>Saved places</Text>
            {places.saved.length > 0 && <Button label={managing ? "Done" : "Manage"} variant="ghost"
              fullWidth={false} onPress={() => setManaging(!managing)} />}
          </View>
          {places.saved.length > 0 && !device && (
            <Button label={locating ? "Finding you…" : "Use location to see distances"}
              variant="secondary" onPress={() => locate(false)} disabled={locating || busy} />
          )}
          {places.saved.map(place => {
            const selected = samePoint(places.selected, place) && places.selected?.label === place.label;
            return <View key={`${place.label ?? place.address}:${place.latitude}:${place.longitude}`} style={styles.saved}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected }} disabled={busy}
                onPress={() => useSaved(place)} style={styles.addressRow}>
                <View style={styles.headerRow}>
                  <Text variant="h3" style={styles.heading}>{place.label || "Saved pickup area"}</Text>
                  {selected && <Text variant="bodySm" color={color.brand[700]}>Selected</Text>}
                </View>
                <Text variant="bodySm" color={color.neutral.inkMuted}>{place.address || "Address unavailable"}</Text>
                {device && <Text variant="bodySm" color={color.brand[700]}>{distanceFrom(device, place)}</Text>}
              </Pressable>
              {managing && <View style={styles.labelChoices}>
                <Button label="Edit" variant="ghost" fullWidth={false} disabled={busy} onPress={() => startMap(place, place)} />
                <Button label="Remove" variant="ghost" fullWidth={false} disabled={busy} onPress={async () => {
                  setBusy(true);
                  setError("");
                  try { await remove(place); }
                  catch { setError("Couldn’t remove this saved place."); }
                  finally { setBusy(false); }
                }} />
              </View>}
            </View>;
          })}
          {places.saved.length === 0 && <Text variant="bodySm" color={color.neutral.inkMuted}>Save an area as Home, Work, or a custom name.</Text>}

          <TextField label="Search an area or address" placeholder="Neighbourhood, landmark, or address"
            value={query} maxLength={200} onChangeText={setQuery} returnKeyType="search" onSubmitEditing={search} />
          <Button label="Search" disabled={query.trim().length < 3 || locating} loading={busy} onPress={search} />
          {results?.map(place => <Pressable accessibilityRole="button" key={`${place.address}:${place.latitude}:${place.longitude}`}
            onPress={() => startMap(place)} style={styles.addressRow}>
            <Text>{place.address}</Text>
          </Pressable>)}
          {results?.length === 0 && <Text>No matching places. Try a nearby landmark.</Text>}
          {results !== null && <Text onPress={() => Linking.openURL("https://www.openstreetmap.org/copyright")}
            variant="bodySm" color={color.neutral.inkMuted}>Search © OpenStreetMap contributors</Text>}
          <Button label="Use current location" variant="secondary" disabled={busy || locating} onPress={() => locate(true)} />
          <Button label="Choose on map" variant="secondary" disabled={busy || locating}
            onPress={() => startMap(places.selected ?? (device ? { ...device, address: "", source: "gps" } : null))} />
          {!!error && <Text accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text>}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: frost.scrim },
  dismiss: { flex: 1 },
  sheet: { maxHeight: "94%", width: "100%", maxWidth: 580, alignSelf: "center", borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg, overflow: "hidden" },
  content: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.xs },
  headerRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  heading: { flex: 1, minWidth: 0 },
  saved: { borderBottomWidth: 1, borderBottomColor: color.neutral.border },
  addressRow: { minHeight: 48, paddingVertical: spacing.xs, gap: spacing.xxs },
  active: { backgroundColor: color.brand[100], padding: spacing.sm, borderRadius: radius.sm, gap: spacing.xxs },
  labelChoices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  mapScreen: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.md },
  mapArea: { flex: 1, minHeight: 96 },
  locate: { position: "absolute", right: spacing.sm, bottom: spacing.xl, zIndex: 600 },
  mapPanel: { height: "43%", borderTopWidth: 1, borderTopColor: color.neutral.border },
  panelScroll: { flex: 1, minHeight: 0 },
  mapFooter: { paddingTop: spacing.xs, paddingHorizontal: spacing.md, borderTopWidth: 1, borderTopColor: color.neutral.border },
});
