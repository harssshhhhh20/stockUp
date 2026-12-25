import { Platform } from "react-native";
import * as Location from "expo-location";
import type { Coords } from "../state/useLocation";
import { readableAddress } from "./placeAddress";
import { api } from "../api/client";

export async function resolvePickupAddress(point: Coords, signal: AbortSignal) {
  const native = Platform.OS === "web" ? "" : await nativeAddress(point);
  if (native || signal.aborted) return { address: native, openStreetMap: false };
  const address = await api.get<string>("/api/v1/places/reverse",
    { lat: point.latitude, lon: point.longitude }, true, signal);
  return { address: readableAddress(address), openStreetMap: true };
}

async function nativeAddress(point: Coords) {
  try {
    const [result] = await Location.reverseGeocodeAsync(point);
    if (!result) return "";
    const street = [result.streetNumber, result.street].filter(Boolean).join(" ");
    const fields = [street || result.name, result.district, result.city || result.subregion, result.region, result.postalCode];
    return readableAddress(result.formattedAddress)
      || readableAddress([...new Set(fields.filter(Boolean))].join(", "));
  } catch {
    return "";
  }
}
