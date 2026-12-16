import { useEffect, useState } from "react";
import { AccessibilityInfo, LayoutAnimation } from "react-native";

export function useMotionEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduced) => {
      changed = true;
      setEnabled(!reduced);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (active && !changed) setEnabled(!reduced);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return enabled;
}

export function animateLayout(enabled: boolean) {
  if (enabled) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}
