import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { type Coords, useLocation } from "./useLocation";
import { useAuth } from "./AuthContext";
import { AreaSheet } from "../components/AreaSheet";
import { readableAddress, samePoint } from "../lib/placeAddress";
import { DEFAULT_SHOP_RANGE_METERS, isShopRangeMeters } from "../lib/shopRange";

export type Place = Coords & { address: string; label?: string; source?: "gps" | "map" | "search" };
export type Places = { selected: Place | null; saved: Place[] };
const empty: Places = { selected: null, saved: [] };
function cleanPlace(place: Place): Place {
  return { ...place, address: readableAddress(place.address), label: readableAddress(place.label) || undefined };
}
const Context = createContext({
  coords: null as Place | null,
  deviceCoords: null as Coords | null,
  requestDevice: async (): Promise<Coords | null> => null,
  open: () => {},
  openCurrent: () => {},
  loading: true,
  rangeMeters: null as number | null,
  setRangeMeters: (_meters: number) => {},
});
export const useShoppingArea = () => useContext(Context);

export function ShoppingAreaProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  const account = profile?.id ?? profile?.email ?? "";
  return <AreaState key={account} account={account}>{children}</AreaState>;
}

function AreaState({ account, children }: { account: string; children: React.ReactNode }) {
  const gps = useLocation(false);
  const [places, setPlaces] = useState<Places>(empty);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState<"current" | "search" | null>(null);
  const [rangeMeters, setRange] = useState<number | null>(null);
  const rangeWrites = useRef(Promise.resolve());
  const rangeKey = "stockup.pickupRadius." + account;
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(rangeKey).then(raw => {
      const saved = Number(raw);
      if (active) setRange(isShopRangeMeters(saved) ? saved : DEFAULT_SHOP_RANGE_METERS);
    }).catch(() => { if (active) setRange(DEFAULT_SHOP_RANGE_METERS); });
    return () => { active = false; };
  }, [rangeKey]);
  const setRangeMeters = useCallback((meters: number) => {
    if (!isShopRangeMeters(meters)) return;
    setRange(meters);
    rangeWrites.current = rangeWrites.current
      .then(() => AsyncStorage.setItem(rangeKey, String(meters)))
      .catch(() => {});
  }, [rangeKey]);
  const key = "stockup.places." + account;
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then(raw => {
      if (active && raw) {
        const data = JSON.parse(raw);
        if (Array.isArray(data.saved)) {
          setPlaces({ selected: data.selected ? cleanPlace(data.selected) : null, saved: data.saved.map(cleanPlace) });
        }
      }
    }).catch(() => {}).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [key]);
  const open = useCallback(() => setSheet("search"), []);
  const openCurrent = useCallback(() => setSheet("current"), []);
  async function persist(next: Places) {
    await AsyncStorage.setItem(key, JSON.stringify(next));
    setPlaces(next);
  }
  async function select(place: Place) {
    await persist({ ...places, selected: cleanPlace(place) });
    setSheet(null);
  }
  async function save(place: Place, previous?: Place) {
    const savedPlace = cleanPlace(place);
    const matchesLabel = (candidate: Place | null, name?: string) => !!name
      && candidate?.label?.toLowerCase() === name.toLowerCase();
    const selected = previous && matchesLabel(places.selected, previous.label) && samePoint(places.selected, previous)
      || matchesLabel(places.selected, savedPlace.label) && samePoint(places.selected, savedPlace)
      ? savedPlace : places.selected;
    const saved = [savedPlace, ...places.saved.filter(entry =>
      !matchesLabel(entry, savedPlace.label) && !(previous === entry))];
    await persist({ selected, saved });
  }
  async function remove(place: Place) {
    const matches = (candidate: Place | null) => candidate?.label === place.label && samePoint(candidate, place);
    const selected = places.selected && matches(places.selected)
      ? { ...places.selected, label: undefined }
      : places.selected;
    const next = { selected, saved: places.saved.filter(saved => !matches(saved)) };
    await persist(next);
  }
  return <Context.Provider value={{ coords: places.selected, deviceCoords: gps.coords, requestDevice: gps.request,
    open, openCurrent, loading, rangeMeters, setRangeMeters }}>
    {children}
    {sheet && <AreaSheet start={sheet} places={places} loading={loading} historyKey={key + ".recent-searches"}
      select={select} save={save} remove={remove} requestDevice={gps.requestDetailed}
      close={() => setSheet(null)} />}
  </Context.Provider>;
}
