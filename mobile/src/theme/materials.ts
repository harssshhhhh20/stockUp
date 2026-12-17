import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

export function useOpaqueMaterials() {
  const [opaque, setOpaque] = useState(true);

  useEffect(() => {
    if (Platform.OS === "web") {
      const preference = window.matchMedia("(prefers-reduced-transparency: reduce), (forced-colors: active)");
      const update = () => setOpaque(preference.matches);
      update();
      preference.addEventListener("change", update);
      return () => preference.removeEventListener("change", update);
    }
    if (Platform.OS !== "ios") return;

    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener("reduceTransparencyChanged", (enabled) => {
      changed = true;
      setOpaque(enabled);
    });
    AccessibilityInfo.isReduceTransparencyEnabled().then(enabled => {
      if (active && !changed) setOpaque(enabled);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return opaque;
}
