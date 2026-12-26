import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const welcomeKey = "stockup.hasSeenWelcome";
const skippedKey = "stockup.welcomeSkipped";

export function useWelcomeState(signedIn: boolean, booting: boolean) {
  const [showWelcome, setShowWelcome] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    AsyncStorage.multiGet([welcomeKey, skippedKey]).then(values => {
      if (live) setShowWelcome(values.every(([, value]) => value !== "true"));
    }).catch(() => { if (live) setShowWelcome(false); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!booting && signedIn && showWelcome === true) {
      setShowWelcome(false);
      void AsyncStorage.setItem(skippedKey, "true").catch(() => {});
    }
  }, [booting, showWelcome, signedIn]);

  const markPresented = useCallback(() => {
    setShowWelcome(false);
    void AsyncStorage.setItem(welcomeKey, "true").catch(() => {});
  }, []);

  return { showWelcome, markPresented };
}
