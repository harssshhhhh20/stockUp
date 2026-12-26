import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Image, Platform, StyleSheet, View } from "react-native";
import { color } from "../theme/tokens";
import { motionTokens, useMotionPreference } from "../theme/motion";

export const brandMark = require("../../assets/brand/mark.png");
const layers = {
  disc: require("../../assets/brand/launch-disc.png"),
  left: require("../../assets/brand/launch-left.png"),
  right: require("../../assets/brand/launch-right.png"),
  bag: require("../../assets/brand/launch-bag.png"),
};
const discDuration = 180;
const handshakeDuration = 500;
const bagDuration = 150;
const settleDuration = 150;
const introDuration = discDuration + handshakeDuration + bagDuration + settleDuration;
const discEnd = discDuration / introDuration;
const handshakeEnd = (discDuration + handshakeDuration) / introDuration;
const bagEnd = (introDuration - settleDuration) / introDuration;
const settlePeak = (introDuration - 65) / introDuration;
type Bounds = { x: number; y: number; width: number; height: number };
type Anchor = React.ComponentRef<typeof View>;
const LaunchContext = createContext({
  active: false, register: (_anchor: Anchor | null) => {}, reveal: null as Animated.Value | null,
});
export const useBrandLaunch = () => useContext(LaunchContext);
export function useLaunchReveal(start: number, end: number) {
  const { reveal } = useBrandLaunch();
  return useMemo(() => reveal ? {
    opacity: reveal.interpolate({ inputRange: [start, end], outputRange: [0, 1], extrapolate: "clamp" }),
  } : undefined, [end, reveal, start]);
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
  const context = useMemo(() => ({ active, register, reveal }), [active, register, reveal]);

  useEffect(() => {
    if (motion == null) return;
    if (!motion) { stage.setValue(1); setIntroDone(true); return; }
    const intro = Animated.timing(stage, {
      toValue: 1, duration: introDuration, easing: Easing.linear, useNativeDriver: motionTokens.native, isInteraction: false,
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
          toValue: 1, duration: measured ? 550 : 180,
          easing: motionTokens.ease, useNativeDriver: motionTokens.native, isInteraction: false,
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
  const finishedLogo = stage.interpolate({ inputRange: [0, bagEnd, settlePeak, 1], outputRange: [0, 0, 1, 1] });
  const revealLayer = (source: number, start: number, end: number, offset: number) => (
    <Animated.Image source={source} resizeMode="contain" fadeDuration={0}
      style={[styles.layer, {
        opacity: stage.interpolate({ inputRange: [0, start, end, 1], outputRange: [0, 0, 1, 1] }),
        transform: [{ translateX: stage.interpolate({ inputRange: [0, start, end, 1], outputRange: [offset, offset, 0, 0] }) }],
      }]} />
  );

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
        <Animated.View style={[styles.paper, { opacity: travel.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} />
        <Animated.View style={[styles.mark, { width: size, height: size, left: cx - size / 2, top: cy - size / 2,
          opacity: destination ? 1 : travel.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [
            { translateX: travel.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
            { translateY: travel.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) },
            { scale: travel.interpolate({ inputRange: [0, 1], outputRange: [1, destination ? destination.width / size : 1] }) },
          ],
        }]}>
          {motion == null ? null : motion && !introDone ? <Animated.View style={[styles.layer, {
            transform: [{ scale: stage.interpolate({ inputRange: [0, discEnd, bagEnd, settlePeak, 1], outputRange: [0.75, 1, 1, 1.025, 1] }) }],
          }]}>
            <Image source={layers.disc} fadeDuration={0} style={styles.layer} />
            {revealLayer(layers.left, discEnd, handshakeEnd, -size * 0.14)}
            {revealLayer(layers.right, discEnd, handshakeEnd, size * 0.14)}
            {revealLayer(layers.bag, handshakeEnd, bagEnd, 0)}
            <Animated.Image source={brandMark} fadeDuration={0} style={[styles.layer, { opacity: finishedLogo }]} />
          </Animated.View> : <Image source={brandMark} fadeDuration={0} style={styles.layer} />}
        </Animated.View>
        {introDone && !ready && <ActivityIndicator color={color.neutral.inkMuted}
          style={{ position: "absolute", top: cy + size / 2 + 16, left: cx - 10, width: 20 }} />}
      </View>}
    </View>
  </LaunchContext.Provider>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 100, elevation: 100 },
  paper: { ...StyleSheet.absoluteFill, backgroundColor: color.neutral.background },
  mark: { position: "absolute" },
  layer: { position: "absolute", width: "100%", height: "100%" },
});
