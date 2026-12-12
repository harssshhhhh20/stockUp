import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, radius, spacing, StatusKey } from "../theme/tokens";
import { Text } from "./Text";

type ToastState = { message: string; kind: StatusKey } | null;

const ToastContext = createContext<(message: string, kind?: StatusKey) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
  }, []);
  const show = useCallback((message: string, kind: StatusKey = "positive") => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    setToast({ message, kind });
    dismissTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const band = toast ? color.status[toast.kind] : color.status.positive;

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.wrap,
            { top: insets.top + 68, backgroundColor: band.strong },
          ]}
        >
          <Text variant="body" color="#fff" weight="semibold">
            {toast.message}
          </Text>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    maxWidth: 580,
    marginHorizontal: "auto",
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    zIndex: 999,
  },
});
