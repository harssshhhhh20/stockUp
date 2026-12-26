import { useEffect, useState } from "react";
import { AccessibilityInfo, Easing, LayoutAnimation, Platform } from "react-native";

export const motionTokens = {
  press: 135,
  count: 180,
  exit: 230,
  enter: 315,
  navigation: 250,
  shared: 430,
  camera: 350,
  radiusChange: 300,
  print: 1500,
  printEase: Easing.bezier(0.35, 0, 0.65, 1),
  score: 820,
  loader: 2700,
  signalWave: 3800,
  signalFrame: 1150,
  stagger: 18,
  ease: Easing.bezier(0.25, 0.4, 0.3, 1),
  spring: { stiffness: 190, damping: 30, mass: 1 },
  radiusSelectionSpring: { stiffness: 430, damping: 34, mass: 0.7 },
  selection: 205,
  native: Platform.OS !== "web",
} as const;

export function useMotionEnabled() {
  return useMotionPreference() === true;
}

export function useMotionPreference() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined" && window.matchMedia) {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => setEnabled(!query.matches);
      update();
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduced) => {
      changed = true;
      setEnabled(!reduced);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (active && !changed) setEnabled(!reduced);
    }).catch(() => { if (active && !changed) setEnabled(false); });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return enabled;
}

export function animateLayout(enabled: boolean, duration: number = motionTokens.enter) {
  if (enabled && Platform.OS !== "web") {
    LayoutAnimation.configureNext({ ...LayoutAnimation.Presets.easeInEaseOut, duration });
  }
}
