import React, { useEffect, useRef, useState } from "react";
import { Animated, Linking, Pressable, StyleSheet, TextInput, View } from "react-native";
import { api } from "../api/client";
import { readableAddress } from "../lib/placeAddress";
import type { Place } from "../state/ShoppingArea";
import { freshMarket } from "../theme/customerHome";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, font, radius, spacing } from "../theme/tokens";
import { CustomerIcon } from "./CustomerUI";
import { Text } from "./Text";

export function AddressSkeleton({ label, count = 1 }: { label: string; count?: number }) {
  const motion = useMotionEnabled();
  const opacity = useRef(new Animated.Value(0.7)).current;
  useEffect(() => {
    if (!motion) return;
    const fade = (toValue: number) => Animated.timing(opacity, { toValue, duration: 850,
      useNativeDriver: motionTokens.native, easing: motionTokens.ease, isInteraction: false });
    const animation = Animated.loop(Animated.sequence([fade(1), fade(0.55)]));
    animation.start();
    return () => { animation.stop(); opacity.setValue(0.7); };
  }, [motion, opacity]);
  return <Animated.View accessibilityRole="progressbar" accessibilityLabel={label} style={[styles.skeletons, { opacity }]}>
    {Array.from({ length: count }, (_, index) => <View key={index} style={styles.skeletonRow}>
      <View style={styles.skeletonLead} /><View style={styles.skeletonShort} />
    </View>)}
  </Animated.View>;
}

export function PlaceIconButton({ icon, label, onPress, disabled, selected, danger }: {
  icon: Parameters<typeof CustomerIcon>[0]["name"]; label: string; onPress: () => void;
  disabled?: boolean; selected?: boolean; danger?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }}
    onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.icon, (pressed || selected) && styles.iconSelected]}>
    <CustomerIcon name={icon} tint={danger ? color.status.urgent.strong : freshMarket.ink} />
  </Pressable>;
}

export function addressLines(address: string) {
  const [primary, ...rest] = address.split(",").map(part => part.trim()).filter(Boolean);
  return { primary, supporting: [...new Set(rest.filter(part => part !== primary))].join(", ") };
}

function Highlight({ value, query }: { value: string; query: string }) {
  const terms = query.trim().split(/\s+/).filter(Boolean);
  const escaped = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = escaped.length ? value.split(new RegExp(`(${escaped.join("|")})`, "gi")) : [value];
  return <>{parts.map((part, index) => index % 2
    ? <Text key={index} style={styles.match}>{part}</Text> : part)}</>;
}

export type SearchHistory = {
  recent: string[];
  remember: (query: string) => void;
  forget: (query?: string) => void;
};

export function PlaceSearch({ history, saved, onPick, onExpand, enabled = true }: {
  history: SearchHistory; saved: Place[]; onPick: (place: Place) => void;
  onExpand?: (expanded: boolean) => void; enabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState<Place[] | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef<{ abort: AbortController; timer: ReturnType<typeof setTimeout> } | null>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => () => {
    request.current?.abort.abort();
    clearTimeout(request.current?.timer);
  }, []);
  function cancel() {
    request.current?.abort.abort();
    clearTimeout(request.current?.timer);
    request.current = null;
  }
  function setOpen(next: boolean) {
    setExpanded(next);
    onExpand?.(next);
  }
  function change(value: string) {
    cancel();
    setQuery(value);
    setResult(null);
    setPending(false);
    setFailed(false);
    setOpen(true);
  }
  function dismiss() {
    change("");
    setOpen(false);
    input.current?.blur();
  }
  function search(value: string) {
    const term = value.trim();
    if (term.length < 3 || !enabled) return;
    change(term);
    input.current?.blur();
    setPending(true);
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const rows = await api.get<{ display_name: string; lat: number; lon: number }[]>(
          "/api/v1/places", { query: term }, true, abort.signal,
        );
        if (abort.signal.aborted) return;
        setResult(rows.flatMap(row => {
          const address = readableAddress(row.display_name);
          const latitude = Number(row.lat);
          const longitude = Number(row.lon);
          return address && Number.isFinite(latitude) && Math.abs(latitude) <= 90
            && Number.isFinite(longitude) && Math.abs(longitude) <= 180
            ? [{ address, latitude, longitude, source: "search" }] : [];
        }));
        history.remember(term);
      } catch {
        if (!abort.signal.aborted) setFailed(true);
      } finally {
        if (!abort.signal.aborted) setPending(false);
      }
    }, 300);
    request.current = { abort, timer };
  }

  const term = query.trim().toLowerCase();
  const localMatches = term ? saved.filter(place => (place.label + " " + place.address).toLowerCase().includes(term)) : [];
  const recent = history.recent.filter(entry => entry.toLowerCase().includes(term));
  const visible = expanded && enabled;
  return <>
    <View style={styles.search}>
      <CustomerIcon name="search" tint={freshMarket.muted} />
      <TextInput ref={input} accessibilityLabel="Search area or address" placeholder="Search area or address"
        placeholderTextColor={freshMarket.muted} editable={enabled} autoCorrect={false} maxLength={200}
        returnKeyType="search" onSubmitEditing={() => search(query)} onFocus={() => setOpen(true)}
        value={query} onChangeText={change} style={styles.input} />
      {visible && <PlaceIconButton icon="close" label="Close address search" onPress={dismiss} />}
    </View>
    {visible && <View style={styles.results}>
      {pending ? <AddressSkeleton label="Searching addresses" count={3} /> : <>
        {failed && <Text accessibilityLiveRegion="polite" variant="bodySm" color={color.status.urgent.strong}>
          Couldn’t search addresses. Try again or choose on the map.
        </Text>}
        {result?.length === 0 && <Text accessibilityLiveRegion="polite" variant="bodySm">No matches. Try a nearby landmark or postcode.</Text>}
        {(result ?? localMatches).map(place => {
          const { primary, supporting } = addressLines(place.address);
          return <Pressable key={`${place.address}:${place.latitude}:${place.longitude}:${place.label ?? ""}`} accessibilityRole="button"
            accessibilityLabel={[place.label, place.address].filter(Boolean).join(", ")}
            style={styles.resultRow} onPress={() => { dismiss(); onPick(place); }}>
            <CustomerIcon name="pin" />
            <View style={styles.resultCopy}>
              <Text weight="semibold"><Highlight value={place.label || primary || "Saved pickup area"} query={query} /></Text>
              {!!(place.label ? place.address : supporting) && <Text variant="bodySm" color={freshMarket.muted}>
                <Highlight value={place.label ? place.address : supporting} query={query} />
              </Text>}
            </View>
          </Pressable>;
        })}
        {result === null && recent.length > 0 && <>
          <View style={styles.recentHeader}>
            <Text weight="bold" variant="bodySm">Recent searches</Text>
            <Pressable accessibilityRole="button" style={styles.textAction} onPress={() => history.forget()}>
              <Text variant="bodySm" weight="semibold">Clear history</Text>
            </Pressable>
          </View>
          {recent.map(entry => <View key={entry} style={styles.recentRow}>
            <Pressable accessibilityRole="button" onPress={() => search(entry)} style={[styles.resultRow, styles.resultCopy]}>
              <CustomerIcon name="clock" /><Text style={styles.resultCopy}><Highlight value={entry} query={query} /></Text>
            </Pressable>
            <PlaceIconButton icon="close" label={`Remove recent search ${entry}`} onPress={() => history.forget(entry)} />
          </View>)}
        </>}
        {term.length >= 3 && (result === null || failed || result.length === 0) &&
          <Pressable accessibilityRole="button" style={styles.searchSubmit} onPress={() => search(query)}>
            <CustomerIcon name="search" /><Text weight="semibold" style={styles.resultCopy}>{failed ? "Retry address search" : `Search for “${query.trim()}”`}</Text>
          </Pressable>}
        {!!result?.length && <Text onPress={() => Linking.openURL("https://www.openstreetmap.org/copyright")}
          variant="caption" color={freshMarket.muted}>Search © OpenStreetMap contributors</Text>}
      </>}
    </View>}
  </>;
}

const styles = StyleSheet.create({
  search: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingLeft: spacing.sm,
    paddingRight: spacing.xxs, borderWidth: 1, borderColor: color.neutral.borderStrong, borderRadius: radius.md, backgroundColor: freshMarket.surface },
  input: { flex: 1, minWidth: 0, minHeight: 44, color: freshMarket.ink, fontSize: 16, fontFamily: font.body.regular, paddingRight: spacing.xxs },
  icon: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  iconSelected: { backgroundColor: freshMarket.accent },
  results: { gap: spacing.xxs },
  resultRow: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xxs },
  resultCopy: { flex: 1, minWidth: 0 },
  match: { backgroundColor: freshMarket.tint, fontFamily: font.body.bold, fontSize: undefined, lineHeight: undefined },
  recentHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" },
  recentRow: { flexDirection: "row", alignItems: "center" },
  textAction: { minHeight: 44, justifyContent: "center" },
  searchSubmit: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.xs,
    backgroundColor: freshMarket.tint, borderRadius: radius.md, paddingHorizontal: spacing.xs },
  skeletons: { gap: spacing.xs },
  skeletonRow: { gap: spacing.xxs, paddingVertical: spacing.xxs },
  skeletonLead: { width: "62%", height: 14, backgroundColor: freshMarket.tint, borderRadius: 5 },
  skeletonShort: { width: "83%", height: 11, backgroundColor: freshMarket.tint, borderRadius: 5 },
});
