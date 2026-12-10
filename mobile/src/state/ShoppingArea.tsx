import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { type Coords, useLocation } from "./useLocation";
import { useAuth } from "./AuthContext";
import { AreaSheet } from "../components/AreaSheet";

export type Place = Coords & { address: string; label?: string; source?: "gps" | "map" | "search" };
type Places = { selected: Place | null; saved: Place[] };
const empty: Places = { selected: null, saved: [] };
const Context = createContext({
  coords: null as Place | null,
  deviceCoords: null as Coords | null,
  requestDevice: async (): Promise<Coords | null> => null,
  open: () => {},
  loading: true,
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
  const [visible, setVisible] = useState(false);
  const key = "stockup.places." + account;
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then(raw => {
      if (active && raw) {
        const data = JSON.parse(raw);
        if (Array.isArray(data.saved)) setPlaces(data);
      }
    }).catch(() => {}).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [key]);
  const open = useCallback(() => setVisible(true), []);
  async function select(place: Place, save: boolean, previousLabel?: string) {
    const saved = save ? [place, ...places.saved.filter(p => p.label?.toLowerCase() !== place.label?.toLowerCase() && p.label !== previousLabel)] : places.saved;
    const next = { selected: place, saved };
    await AsyncStorage.setItem(key, JSON.stringify(next));
    setPlaces(next);
    setVisible(false);
  }
  async function remove(place: Place) {
    const selected = places.selected?.label === place.label
      ? { ...places.selected, label: undefined } as Place
      : places.selected;
    const next = { selected, saved: places.saved.filter(saved => saved.label !== place.label) };
    await AsyncStorage.setItem(key, JSON.stringify(next));
    setPlaces(next);
  }
  return <Context.Provider value={{ coords: places.selected, deviceCoords: gps.coords, requestDevice: gps.request, open, loading }}>
    {children}
    {visible && !loading && <AreaSheet places={places} select={select} remove={remove} requestDevice={gps.request} close={() => setVisible(false)} />}
  </Context.Provider>;
}
