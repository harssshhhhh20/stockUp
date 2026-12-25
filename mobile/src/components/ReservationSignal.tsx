import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { BlurTargetView, BlurView } from "expo-blur";
import Svg, { Path } from "react-native-svg";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, spacing } from "../theme/tokens";
import { Button } from "./Button";
import { LiveTimer } from "./LiveTimer";
import { FadeIn } from "./Motion";
import { Text } from "./Text";
import { StockUpBasketLoader } from "./StockUpBasketLoader";

const diameter = 108;
const endOfWave = 0.88;
const waveDuration = motionTokens.signalWave;
const artwork = [
  "M7 10h18l-2 15H9L7 10z M12 10V7a4 4 0 0 1 8 0v3",
  "M5 13l3-7h16l3 7v3a3 3 0 0 1-5 2 4 4 0 0 1-6 0 4 4 0 0 1-6 0 3 3 0 0 1-5-2v-3z M7 19v8h18v-8 M13 27v-5h6v5",
  "M5 9l11-5 11 5v14l-11 5-11-5V9z M5 9l11 6 11-6 M16 15v13 M11 7l11 6",
];

type Signal = {
  shopName?: string;
  cancelUntil?: string;
  onView?: () => void;
  onCancel?: () => void;
};

export function ReservationSignalHost({ children, signal }: React.PropsWithChildren<{
  signal?: Signal;
}>) {
  const target = useRef<React.ComponentRef<typeof View>>(null);
  const visible = Boolean(signal);
  useLayoutEffect(() => {
    if (Platform.OS !== "web") return;
    const surface = target.current as unknown as HTMLElement | null;
    if (surface) surface.inert = visible;
  }, [visible]);

  return (
    <View style={styles.screen}>
      <BlurTargetView
        ref={target}
        style={styles.screen}
        accessibilityElementsHidden={visible}
        importantForAccessibility={signal ? "no-hide-descendants" : "auto"}
      >
        {children}
      </BlurTargetView>
      {signal && <ReservationSignal {...signal} target={target} />}
    </View>
  );
}

function SignalWave({ index, limit, nearEdge }: { index: number; limit: number; nearEdge: number }) {
  const value = useRef(new Animated.Value(index / 2)).current;
  useEffect(() => {
    const offset = index / 2;
    const timing = (toValue: number, duration: number) => Animated.timing(value, {
      toValue, duration, easing: Easing.linear, useNativeDriver: motionTokens.native,
      isInteraction: false,
    });
    value.setValue(offset);
    // Start subsequent iterations at the circle edge.
    const firstWave = timing(1, waveDuration * (1 - offset));
    const loop = Animated.loop(timing(1, waveDuration));
    firstWave.start(({ finished }) => {
      if (!finished) return;
      value.setValue(0);
      loop.start();
    });
    return () => {
      firstWave.stop();
      loop.stop();
    };
  }, [index, value]);

  return (
    <Animated.View style={[
      styles.wave,
      {
        opacity: value.interpolate({ inputRange: [0, 0.08, nearEdge, endOfWave, 1], outputRange: [0, 0.32, 0.08, 0, 0] }),
        transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [1, limit] }) }],
      },
    ]} />
  );
}

function ReservationSignal({ shopName, cancelUntil, onView, onCancel, target }: Signal & {
  target: React.RefObject<React.ComponentRef<typeof View> | null>;
}) {
  const motion = useMotionEnabled();
  const { width, height } = useWindowDimensions();
  const [icon, setIcon] = useState(0);
  const [foregroundHeight, setForegroundHeight] = useState(0);
  const awaitingResponse = !onView;
  useEffect(() => {
    if (!motion || awaitingResponse) return;
    const timer = setInterval(() => setIcon((old) => (old + 1) % artwork.length), motionTokens.signalFrame);
    return () => clearInterval(timer);
  }, [motion, awaitingResponse]);

  const limit = Math.hypot(width, height) / diameter / endOfWave;
  const nearEdge = Math.min(0.8, Math.max(0.1, (Math.min(width, height) / diameter - 1) / (limit - 1)));
  const centerOffset = Math.max(0, Math.min(
    (foregroundHeight - diameter) / 2,
    (height - foregroundHeight) / 2 - spacing.lg,
  ));
  const artworkPath = <Svg width={55} height={55} viewBox="0 0 32 32" accessible={false}>
    <Path d={artwork[motion ? icon : 0]} fill="none" stroke={color.status.positive.strong}
      strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
  </Svg>;
  return (
    <View style={styles.overlay} accessibilityViewIsModal testID="reservation-signal">
      <BlurView pointerEvents="none" style={StyleSheet.absoluteFill} blurTarget={target}
        blurMethod="dimezisBlurViewSdk31Plus" intensity={55} tint="light" />
      <View pointerEvents="none" style={styles.wash} />
      <View
        onLayout={({ nativeEvent }) => setForegroundHeight(nativeEvent.layout.height)}
        style={[styles.foreground, { transform: [{ translateY: centerOffset }] }]}
      >
        <View style={styles.dial}>
          {motion && <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="reservation-waves">
            {[0, 1].map((index) => <SignalWave key={index} index={index} limit={limit} nearEdge={nearEdge} />)}
          </View>}
          <View style={styles.badge}>
            {awaitingResponse ? <StockUpBasketLoader size="section" label="Sending reservation" /> :
              motion ? <FadeIn key={icon} from={0}>{artworkPath}</FadeIn> : artworkPath}
          </View>
        </View>
        <View style={styles.copy} accessibilityLiveRegion="polite">
          <Text variant="h2" style={styles.center}>Confirming reservation</Text>
          {shopName && <Text variant="bodySm" style={styles.center}>{shopName}</Text>}
        </View>
        {onView && <View style={styles.actions}>
          {cancelUntil && <View style={styles.timer}><LiveTimer expiresAt={cancelUntil} label="Cancel within" /></View>}
          <Button variant="secondary" label="View reservation" onPress={onView} />
          {onCancel && <Button variant="ghost" label="Cancel reservation" onPress={onCancel} />}
        </View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 10, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  wash: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(234, 245, 236, 0.72)" },
  foreground: { width: "100%", maxWidth: 360, alignItems: "center", paddingHorizontal: spacing.lg, gap: spacing.md },
  dial: { width: diameter, height: diameter },
  wave: { ...StyleSheet.absoluteFill, borderRadius: diameter / 2, borderWidth: 1.5, borderColor: color.status.positive.base },
  badge: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: diameter / 2,
    backgroundColor: color.status.positive.soft,
    borderWidth: 1,
    borderColor: color.status.positive.base,
  },
  copy: { gap: spacing.xxs },
  center: { textAlign: "center", color: color.status.positive.strong },
  actions: { alignSelf: "stretch", gap: spacing.xxs },
  timer: { alignItems: "center", marginBottom: spacing.xxs },
});
