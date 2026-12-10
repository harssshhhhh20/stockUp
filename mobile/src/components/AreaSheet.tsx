import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "./Button";
import { Text } from "./Text";
import { TextField } from "./TextField";
import { PinMap } from "./PinMap";
import type { Coords } from "../state/useLocation";
import type { Place } from "../state/ShoppingArea";
import { api } from "../api/client";
import { color, spacing } from "../theme/tokens";

type Props = {
  places: { selected: Place | null; saved: Place[] };
  close: () => void;
  select: (place: Place, save: boolean, previousLabel?: string) => Promise<void>;
  remove: (place: Place) => Promise<void>;
  requestDevice: () => Promise<Coords | null>;
};
export function AreaSheet({ places, select, remove, requestDevice, close }: Props) {
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState<Place | null>(null);
  const [managing, setManaging] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [map, setMap] = useState(false);
  const [point, setPoint] = useState<Place | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);
  async function search() {
    const id = ++generation.current;
    setBusy(true); setError(""); setResults(null);
    try {
      const rows = await api.get<{display_name:string;lat:number;lon:number}[]>("/api/v1/places", { query: query.trim() });
      if (id === generation.current) setResults(rows.map(r => ({address:r.display_name,latitude:r.lat,longitude:r.lon,source:"search"})));
    } catch { if (id === generation.current) setError("Couldn’t search places. Try again or choose on the map."); }
    finally { if (id === generation.current) setBusy(false); }
  }
  async function locate() {
    setBusy(true); setError("");
    const coords = await requestDevice();
    if (coords) setPoint({...coords,address:"Current location",source:"gps"});
    else setError("Location is unavailable. Search an address or choose on the map.");
    setBusy(false);
  }
  async function confirm(p: Place, save: boolean) {
    setBusy(true);
    try { await select(p, save, editing?.label); }
    catch { setError("Couldn’t save this location. Please try again."); setBusy(false); }
  }
  function row(title:string, onPress:()=>void, subtitle?:string) {
    return <Pressable accessibilityRole="button" key={title + (subtitle ?? "")} onPress={onPress} disabled={busy}
      style={({pressed})=>({paddingVertical:12, minHeight:48, opacity:pressed ? 0.6 : 1, borderBottomWidth:1,borderColor:color.neutral.border})}>
      <Text weight="semibold">{title}</Text>{subtitle && <Text variant="bodySm" color={color.neutral.inkMuted}>{subtitle}</Text>}
    </Pressable>;
  }
  return <Modal visible transparent animationType="slide" onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{flex:1,justifyContent:"flex-end",backgroundColor:"rgba(12,28,25,0.46)",paddingTop:insets.top+12}}>
      <Pressable accessibilityLabel="Dismiss location options" onPress={close} style={{flex:1}} />
      <View accessibilityViewIsModal style={{maxHeight:"94%",width:"100%",maxWidth:580,alignSelf:"center",borderTopLeftRadius:24,borderTopRightRadius:24,backgroundColor:color.neutral.surface,paddingBottom:Math.max(12,insets.bottom)}}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:spacing.lg,gap:spacing.sm}}>
          <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
            <Text variant="h2" style={{flex:1}}>{map ? "Choose on map" : point ? "Confirm pickup area" : "Choose where to find shops"}</Text>
            <Pressable accessibilityRole="button" onPress={close} style={{minHeight:48,justifyContent:"center"}}><Text>Close</Text></Pressable>
          </View>
          {map && <PinMap point={point ?? places.selected} onPick={p=>setPoint({...p,source:"map",address:`Map pin · ${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}`})} />}
          {point ? <>
            <View style={{flexDirection:"row", flexWrap:"wrap", gap:8}}>
              {["Home", "Work"].map(value => <Button key={value} fullWidth={false} variant={label === value ? "primary" : "secondary"} label={value} onPress={() => setLabel(value)} />)}
            </View>
            <Text weight="semibold">{point.address}</Text>
            <TextField label="Save as (optional)" placeholder="Home, Work, or a custom name" maxLength={48} value={label} onChangeText={setLabel}/>
            <Button loading={busy} label={label.trim() ? "Save and use this place" : "Use this location"} onPress={()=>confirm({...point,label:label.trim() || undefined},!!label.trim())} disabled={!!editing && !label.trim()}/>
            <Button variant="ghost" label="Choose another place" onPress={()=>{setPoint(null);setMap(false);setLabel("");setEditing(null);}}/>
          </> : map ? <Text>Tap the map to place your pickup pin.</Text> : <>
            <TextField label="Search an area or address" placeholder="Neighbourhood, landmark, or address" value={query} maxLength={200} onChangeText={setQuery} returnKeyType="search" onSubmitEditing={()=>{if(query.trim().length>=3 && !busy) search();}}/>
            <Button label="Search" disabled={query.trim().length<3} loading={busy} onPress={search}/>
            {results?.map(p=>row(p.address,()=>setPoint(p)))}
            {results?.length === 0 && <Text>No matching places. Try a nearby landmark.</Text>}
            {results !== null && <Text onPress={()=>Linking.openURL("https://www.openstreetmap.org/copyright")} variant="caption">Search © OpenStreetMap contributors</Text>}
            {row("Use current location",locate)}
            {row("Choose on map",()=>{setMap(true);setPoint(places.selected);})}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text variant="h3" style={{ flex: 1 }}>Saved places</Text>
              {!!places.saved.length && <Button label={managing ? "Done" : "Manage"} variant="ghost" fullWidth={false} onPress={() => setManaging(!managing)} />}
            </View>
            {places.saved.length ? places.saved.map(place => (
              <View key={place.label ?? place.address}>
                {row((place.label === places.selected?.label ? "✓ " : "") + (place.label || place.address), () => confirm(place, false), place.address)}
                {managing && <View style={{flexDirection:"row", flexWrap:"wrap"}}>
                  <Button label="Edit" variant="ghost" fullWidth={false} onPress={() => {
                    setEditing(place); setPoint(place); setLabel(place.label ?? "");
                  }}/>
                  <Button label="Remove" variant="ghost" fullWidth={false} onPress={async () => {
                    setBusy(true);
                    try { await remove(place); }
                    catch { setError("Couldn’t remove this saved place."); }
                    finally { setBusy(false); }
                  }} disabled={busy}/>
                </View>}
              </View>
            )) : <Text variant="bodySm">Save an area as Home, Work, or a custom name.</Text>}
          </>}
          {!!error && <Text accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text>}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
