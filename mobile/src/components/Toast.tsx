import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, radius, spacing, StatusKey } from "../theme/tokens";
import { Text } from "./Text";
import { motionTokens, useMotionEnabled } from "../theme/motion";

type ToastState = { message: string; kind: StatusKey } | null;

const ToastContext = createContext<(message: string, kind?: StatusKey) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const motion = useMotionEnabled();
  const entrance = useRef(new Animated.Value(1)).current;

  useEffect(() => () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
  }, []);
  const show = useCallback((message: string, kind: StatusKey = "positive") => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    setToast({ message, kind });
    dismissTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    if (!toast || !motion) {
      entrance.setValue(1);
      return;
    }
    entrance.setValue(0);
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: motionTokens.enter,
      easing: motionTokens.ease,
      useNativeDriver: motionTokens.native,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, motion, toast]);

  const band = toast ? color.status[toast.kind] : color.status.positive;

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.wrap,
            { bottom: Math.max(insets.bottom, spacing.xs) + 68, backgroundColor: band.strong },
            { opacity: entrance, transform: [
              { translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [3, 0] }) },
            ] },
          ]}
        >
          <Text variant="body" color="#fff" weight="semibold">
            {toast.message}
          </Text>
        </Animated.View>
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
