import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { color, spacing } from "../theme/tokens";
import { motionTokens, useMotionPreference } from "../theme/motion";

export const brandMark = require("../../assets/brand/mark.png");
const brandHoldEnd = 850;
const dockEnd = 550;
const revealStart = 250;
const destinationEnd = 750;
type Bounds = { x: number; y: number; width: number; height: number };
type Anchor = React.ComponentRef<typeof View>;
const LaunchContext = createContext({
  active: false, docked: null as Animated.AnimatedInterpolation<number> | null, register: (_anchor: Anchor | null) => {}, reveal: null as Animated.Value | null,
});
export const useBrandLaunch = () => useContext(LaunchContext);
export function useLaunchReveal(start: number, end: number, offset = 4) {
  const { reveal } = useBrandLaunch();
  return useMemo(() => reveal ? {
    opacity: reveal.interpolate({ inputRange: [revealStart + start * 500, revealStart + end * 500], outputRange: [0, 1], extrapolate: "clamp" }),
    transform: [{ translateY: reveal.interpolate({
      inputRange: [revealStart + start * 500, revealStart + end * 500], outputRange: [offset, 0], extrapolate: "clamp",
    }) }],
  } : undefined, [end, offset, reveal, start]);
}

function measure(view: Anchor | null): Promise<Bounds | null> {
  return new Promise(resolve => {
    if (!view) { resolve(null); return; }
    const timeout = setTimeout(() => resolve(null), 150);
    view.measureInWindow((x, y, width, height) => {
      clearTimeout(timeout);
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });
}

export function LaunchAnimation({ ready, children }: React.PropsWithChildren<{ ready: boolean }>) {
  const motion = useMotionPreference();
  const stage = useRef(new Animated.Value(0)).current;
  const travel = useRef(new Animated.Value(0)).current;
  const viewport = useRef<Anchor>(null);
  const content = useRef<Anchor>(null);
  const anchor = useRef<Anchor | null>(null);
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const [introDone, setIntroDone] = useState(false);
  const [active, setActive] = useState(true);
  const [destination, setDestination] = useState<Bounds | null>(null);
  const size = Math.max(110, Math.min(140, Math.min(layout.width, layout.height) * 0.34));
  const register = useCallback((node: Anchor | null) => { anchor.current = node; }, []);
  const reveal = active && motion ? travel : null;
  const docked = useMemo(() => active && destination ? travel.interpolate({
    inputRange: [destinationEnd - 1, destinationEnd], outputRange: [0, 1], extrapolate: "clamp",
  }) : null, [active, destination, travel]);
  const context = useMemo(() => ({ active, register, reveal, docked }), [active, docked, register, reveal]);

  useEffect(() => {
    if (motion == null) return;
    if (!motion) { stage.setValue(brandHoldEnd); setIntroDone(true); return; }
    const intro = Animated.timing(stage, {
      toValue: brandHoldEnd, duration: brandHoldEnd, easing: Easing.linear, useNativeDriver: motionTokens.native, isInteraction: false,
    });
    intro.start(result => { if (result.finished) setIntroDone(true); });
    return () => intro.stop();
  }, [motion, stage]);

  useEffect(() => {
    if (!active || !ready || !introDone || !layout.width || motion == null) return;
    let cancelled = false;
    let animation: Animated.CompositeAnimation | undefined;
    let frame = 0;
    let retry: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 320;
    async function start() {
      if (cancelled) return;
      const target = motion ? anchor.current : null;
      if (motion && !target && Date.now() < deadline) {
        retry = setTimeout(start, 32);
        return;
      }
      const [root, bounds] = target ? await Promise.all([measure(viewport.current), measure(target)]) : [null, null];
      if (cancelled) return;
      const measured = root && bounds ? { ...bounds, x: bounds.x - root.x, y: bounds.y - root.y } : null;
      setDestination(measured);
      frame = requestAnimationFrame(() => {
        if (cancelled) return;
        animation = Animated.timing(travel, {
          toValue: destinationEnd, duration: measured ? destinationEnd : 180,
          easing: Easing.linear, useNativeDriver: motionTokens.native, isInteraction: false,
        });
        animation.start(result => { if (result.finished && !cancelled) setActive(false); });
      });
    }
    frame = requestAnimationFrame(start);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      clearTimeout(retry);
      animation?.stop();
      travel.setValue(0);
    };
  }, [active, introDone, layout.height, layout.width, motion, ready, travel]);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = content.current as unknown as HTMLElement | null;
    if (node) node.inert = active;
  }, [active]);

  const cx = layout.width / 2;
  const cy = layout.height / 2;
  const x = destination ? destination.x + destination.width / 2 - cx : 0;
  const y = destination ? destination.y + destination.height / 2 - cy : 0;
  const fly = (value: number, end: number) => travel.interpolate({
    inputRange: [0, dockEnd], outputRange: [value, end], easing: motionTokens.ease, extrapolate: "clamp",
  });
  const brandOpacity = travel.interpolate({ inputRange: [0, 320], outputRange: [1, 0], extrapolate: "clamp" });
  const brandLine = (start: number, end: number) => ({
    opacity: stage.interpolate({ inputRange: [start, end], outputRange: [0, 1], extrapolate: "clamp" }),
    transform: [{ translateY: stage.interpolate({ inputRange: [start, end], outputRange: [6, 0], extrapolate: "clamp" }) }],
  });

  return <LaunchContext.Provider value={context}>
    <View style={styles.root} ref={viewport} collapsable={false}
      onLayout={({ nativeEvent: { layout: next } }) => setLayout(current =>
        current.width === next.width && current.height === next.height ? current : { width: next.width, height: next.height })}>
      <View ref={content} collapsable={false} style={styles.root} pointerEvents={active ? "none" : "auto"}
        accessibilityElementsHidden={active} importantForAccessibility={active ? "no-hide-descendants" : "auto"}>
        {children}
      </View>
      {active && <View style={styles.overlay} testID="stockup-launch" accessibilityViewIsModal
        accessibilityRole="progressbar" accessibilityLabel="Opening StockUp">
        <Animated.View style={[styles.paper, { opacity: travel.interpolate({
          inputRange: [destination ? revealStart : 0, destinationEnd], outputRange: [1, 0], extrapolate: "clamp",
        }) }]} />
        <Animated.View style={[styles.mark, { width: size, height: size, left: cx - size / 2, top: cy - size / 2,
          opacity: destination
            ? travel.interpolate({ inputRange: [destinationEnd - 1, destinationEnd], outputRange: [1, 0], extrapolate: "clamp" })
            : travel.interpolate({ inputRange: [0, destinationEnd], outputRange: [1, 0] }),
          transform: [{ translateX: fly(0, x) }, { translateY: fly(0, y) }, { scale: fly(1, destination ? destination.width / size : 1) }],
        }]}>
          {motion != null && <Animated.Image source={brandMark} fadeDuration={0} resizeMode="contain"
            style={[styles.logo, motion && {
              opacity: stage.interpolate({ inputRange: [0, 300], outputRange: [0, 1], extrapolate: "clamp" }),
              transform: [{ scale: stage.interpolate({ inputRange: [0, 300], outputRange: [0.85, 1], extrapolate: "clamp" }) }],
            }]} />}
        </Animated.View>
        {motion != null && <Animated.View style={[styles.brandCopy, { top: cy + size / 2 + spacing.xs, opacity: brandOpacity }]}>
          <Animated.View style={brandLine(200, 390)}><Text variant="h1" style={styles.centerText}>StockUp</Text></Animated.View>
          <Animated.View style={brandLine(285, 500)}>
            <Text variant="bodySm" style={styles.centerText}>Shop local. Pick up with confidence.</Text>
          </Animated.View>
          {introDone && !ready && <ActivityIndicator color={color.neutral.inkMuted} />}
        </Animated.View>}
      </View>}
    </View>
  </LaunchContext.Provider>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 100, elevation: 100 },
  paper: { ...StyleSheet.absoluteFill, backgroundColor: color.neutral.background },
  mark: { position: "absolute" },
  logo: { width: "100%", height: "100%" },
  brandCopy: { position: "absolute", left: spacing.lg, right: spacing.lg, alignItems: "center", gap: spacing.xxs },
  centerText: { textAlign: "center" },
});
