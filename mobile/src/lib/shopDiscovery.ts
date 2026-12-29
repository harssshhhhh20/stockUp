import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { DiscoveryApi } from "../api/endpoints";
import type { NearbyStore } from "../api/types";
import { useShoppingArea } from "../state/ShoppingArea";
import { devicePositionIfAllowed, type Coords } from "../state/useLocation";

function normalizeShopName(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC")
    .toLowerCase().trim().replace(/\s+/g, " ");
}

export function matchShopNames(shops: NearbyStore[], input: string) {
  const query = normalizeShopName(input);
  if (!query) return shops;
  const prefixMatches: NearbyStore[] = [];
  const otherMatches: NearbyStore[] = [];
  for (const shop of shops) {
    const name = normalizeShopName(shop.name);
    if (name.startsWith(query)) prefixMatches.push(shop);
    else if (name.includes(query)) otherMatches.push(shop);
  }
  return [...prefixMatches, ...otherMatches];
}

const noShops: NearbyStore[] = [];
type Discovery = { key: string; shops: NearbyStore[] | null; failed: boolean };

export function useNearbyShops(rangeMeters: number | null) {
  const { coords, deviceCoords, loading: loadingArea } = useShoppingArea();
  const [knownDevice, setKnownDevice] = useState<Coords | null>(null);
  const [discovery, setDiscovery] = useState<Discovery | null>(null);
  const latest = useRef(0);
  const currentDevice = deviceCoords ?? knownDevice;
  const searchArea = coords ?? currentDevice;
  const latitude = searchArea?.latitude;
  const longitude = searchArea?.longitude;
  const key = `${latitude}:${longitude}:${rangeMeters}`;
  const result = discovery?.key === key ? discovery : null;

  useFocusEffect(useCallback(() => {
    let active = true;
    devicePositionIfAllowed().then(position => {
      if (active) setKnownDevice(position);
    }).catch(() => {});
    return () => { active = false; };
  }, []));

  const reload = useCallback(async () => {
    if (latitude == null || longitude == null || rangeMeters == null) return;
    const id = ++latest.current;
    setDiscovery(previous => ({ key, shops: previous?.key === key ? previous.shops : null, failed: false }));
    try {
      const nearby = await DiscoveryApi.nearby(latitude, longitude, rangeMeters);
      if (id === latest.current) {
        setDiscovery({ key, shops: nearby.filter(shop => shop.businessType !== "RESTAURANT"), failed: false });
      }
    } catch {
      if (id === latest.current) {
        setDiscovery(previous => ({ key, shops: previous?.key === key ? previous.shops : null, failed: true }));
      }
    }
  }, [latitude, longitude, rangeMeters, key]);

  useFocusEffect(useCallback(() => {
    void reload();
    return () => { latest.current++; };
  }, [reload]));

  return {
    currentDevice, searchArea, reload,
    shops: result?.shops ?? noShops,
    loading: rangeMeters == null || loadingArea || (!!searchArea && !result?.shops && !result?.failed),
    failed: result?.failed ?? false,
  };
}
