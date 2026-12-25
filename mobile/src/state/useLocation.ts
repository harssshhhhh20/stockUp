import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as Location from "expo-location";

export type Coords = { latitude: number; longitude: number };
export type DeviceLocation = { coords: Coords } | { issue: "denied" | "unavailable" | "timeout" };
const locationTimeout = 12_000;

async function getDeviceLocation(): Promise<DeviceLocation> {
  if (Platform.OS === "web") {
    if (!globalThis.navigator?.geolocation) return { issue: "unavailable" };
    return new Promise(resolve => navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => resolve({ coords: { latitude, longitude } }),
      error => resolve({ issue: error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "unavailable" }),
      { timeout: locationTimeout, maximumAge: 0 },
    ));
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted && (!permission.canAskAgain || !(await Location.requestForegroundPermissionsAsync()).granted)) {
      return { issue: "denied" };
    }
    if (!(await Location.hasServicesEnabledAsync())) return { issue: "unavailable" };
    return await Promise.race([
      new Promise<DeviceLocation>(resolve => { timer = setTimeout(() => resolve({ issue: "timeout" }), locationTimeout); }),
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).then(
        ({ coords: { latitude, longitude } }): DeviceLocation => ({ coords: { latitude, longitude } }),
      ),
    ]);
  } catch {
    return { issue: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}

export async function devicePositionIfAllowed(): Promise<Coords | null> {
  const permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted) return null;
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { latitude: position.coords.latitude, longitude: position.coords.longitude };
}

/**
 * "Nearby" only means anything if we know where the user actually is, so the
 * app asks for location rather than assuming a city. Permission can be denied
 * — callers get `null` coords and are expected to say so in the UI instead of
 * silently searching the wrong place.
 */
export type LocationState = {
  coords: Coords | null;
  status: "idle" | "loading" | "granted" | "denied" | "error";
  request: () => Promise<Coords | null>;
  requestDetailed: () => Promise<DeviceLocation>;
};

export function useLocation(autoRequest = true): LocationState {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [status, setStatus] = useState<LocationState["status"]>("idle");

  const pending = useRef<Promise<DeviceLocation> | null>(null);
  const requestDetailed = useCallback(() => {
    if (pending.current) return pending.current;
    setStatus("loading");
    const lookup = getDeviceLocation().catch((): DeviceLocation => ({ issue: "unavailable" })).then(result => {
      if ("coords" in result) {
        setCoords(result.coords);
        setStatus("granted");
      } else {
        setStatus(result.issue === "denied" ? "denied" : "error");
      }
      return result;
    }).finally(() => { pending.current = null; });
    pending.current = lookup;
    return lookup;
  }, []);
  const request = useCallback(async () => {
    const result = await requestDetailed();
    return "coords" in result ? result.coords : null;
  }, [requestDetailed]);

  useEffect(() => {
    if (autoRequest) request();
  }, [autoRequest, request]);

  return { coords, status, request, requestDetailed };
}
