import { Platform } from "react-native";
import * as Location from "expo-location";
import type { Coords } from "../state/useLocation";
import { readableAddress } from "./placeAddress";

export async function resolvePickupAddress(point: Coords) {
  if (Platform.OS === "web") return "";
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
