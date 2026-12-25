import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NearbyStore } from "../api/types";
import { formatShopDistance } from "../lib/placeAddress";
import { selectionFeedback } from "../lib/interactionFeedback";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, radius, spacing } from "../theme/tokens";
import { BharosaBadge } from "./BharosaBadge";
import { Button } from "./Button";
import { Text } from "./Text";
import { measureShopPin, ShopPin, shopPinSize, type ShopPinOrigin, type ShopPinPoint } from "./NearbyMap.shared";

type PinFlight = { from: ShopPinPoint; to: ShopPinPoint };

export function MapShopDetails({ shop, origin, onClose, onBuildBasket }: {
  shop: NearbyStore;
  origin?: ShopPinOrigin;
  onClose: () => void;
  onBuildBasket: () => void;
}) {
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const motion = useMotionEnabled();
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const destination = useRef<React.ComponentRef<typeof View>>(null);
  const sharedProgress = useRef(new Animated.Value(0)).current;
  const [laidOut, setLaidOut] = useState(false);
  const [flight, setFlight] = useState<PinFlight | null>(null);
  const [flying, setFlying] = useState(false);
  const sharedAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const closing = useRef(false);
  const closeAction = useRef(onClose);
  closeAction.current = onClose;

  const offset = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const entered = useRef(false);
  const paused = shop.acceptingRequests === false;

  useEffect(() => {
    if (!motion) {
      offset.setValue(0);
      opacity.setValue(1);
      return;
    }
    if (entered.current) return;
    entered.current = true;
    offset.setValue(origin ? 0 : 16);
    opacity.setValue(0.92);
    const entrance = Animated.parallel([
      Animated.spring(offset, { toValue: 0, ...motionTokens.spring, useNativeDriver: motionTokens.native }),
      Animated.timing(opacity, {
        toValue: 1, duration: motionTokens.enter, easing: motionTokens.ease, useNativeDriver: motionTokens.native,
      }),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [motion, offset, opacity, origin]);

  useEffect(() => {
    if (closing.current) {
      closeAction.current();
      return;
    }
    setFlight(null);
    setFlying(false);
    if (!motion || !origin || !laidOut || !frame.current) return;
    let active = true;
    // Stale measurements can jump after a keyboard or window resize.
    const deadline = setTimeout(() => { active = false; }, motionTokens.exit);
    const root = frame.current;
    const windowOrigin = new Promise<ShopPinPoint>(resolve => {
      root.measureInWindow((x, y) => resolve({ x, y }));
    });
    void Promise.all([origin(), measureShopPin(destination.current), windowOrigin]).then(([from, to, base]) => {
      if (!active || closing.current || !from || !to) return;
      const local = (point: ShopPinPoint) => ({ x: point.x - base.x, y: point.y - base.y });
      const start = local(from);
      const end = local(to);
      if (start.x < 0 || start.x > width || start.y < 0 || start.y > height) return;
      sharedProgress.setValue(0);
      setFlight({ from: start, to: end });
      setFlying(true);
      const animation = Animated.timing(sharedProgress, {
        toValue: 1, duration: motionTokens.shared, easing: motionTokens.ease,
        useNativeDriver: motionTokens.native, isInteraction: false,
      });
      sharedAnimation.current = animation;
      animation.start(({ finished }) => { if (finished && active && !closing.current) setFlying(false); });
      clearTimeout(deadline);
    }).catch(() => {});
    return () => {
      active = false;
      clearTimeout(deadline);
      sharedAnimation.current?.stop();
    };
  }, [laidOut, motion, origin, sharedProgress, width, height]);

  const dismiss = useCallback(() => {
    if (closing.current) return;
    if (!motion || !flight) {
      closeAction.current();
      return;
    }
    closing.current = true;
    setFlying(true);
    sharedAnimation.current?.stop();
    const animation = Animated.parallel([
      Animated.timing(sharedProgress, {
        toValue: 0, duration: motionTokens.exit, easing: motionTokens.ease,
        useNativeDriver: motionTokens.native, isInteraction: false,
      }),
      Animated.timing(opacity, {
        toValue: 0, duration: motionTokens.exit, easing: motionTokens.ease,
        useNativeDriver: motionTokens.native, isInteraction: false,
      }),
    ]);
    sharedAnimation.current = animation;
    animation.start(({ finished }) => { if (finished) closeAction.current(); });
  }, [flight, motion, opacity, sharedProgress]);

  const drag = useMemo(() => {
    const settle = () => {
      if (!motion) {
        offset.setValue(0);
        return;
      }
      Animated.spring(offset, { toValue: 0, ...motionTokens.spring, useNativeDriver: motionTokens.native }).start();
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 6 && gesture.dy > Math.abs(gesture.dx),
      onPanResponderGrant: () => offset.stopAnimation(),
      onPanResponderMove: (_, gesture) => {
        if (motion) offset.setValue(Math.max(0, gesture.dy));
      },
      onPanResponderRelease: (_, gesture) => {
        // A drag is already a spatial exit, so dismiss directly from its current position.
        if (gesture.dy > 90 || (gesture.dy > 25 && gesture.vy > 0.85)) closeAction.current();
        else settle();
      },
      onPanResponderTerminate: settle,
    });
  }, [motion, offset]);

  return (
    <Modal visible transparent animationType="none" onRequestClose={dismiss}>
      <View ref={frame} collapsable={false} style={styles.frame}>
        <Pressable style={styles.backdrop} accessible={false} focusable={false} onPress={dismiss} />
        <Animated.View accessibilityViewIsModal style={[styles.sheet, {
          maxHeight: height - insets.top - spacing.md,
          paddingBottom: Math.max(insets.bottom, spacing.md),
          opacity, transform: [{ translateY: offset }],
        }]}>
          <View {...drag.panHandlers} style={styles.handleZone} accessible={false}>
            <View style={styles.handle} />
          </View>
          <View style={styles.header}>
            <View ref={destination} collapsable={false} onLayout={() => setLaidOut(true)}
              accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
              style={motion && flying ? styles.inFlight : undefined}>
              <ShopPin selected paused={paused} />
            </View>
            <Text variant="h2" accessibilityRole="header" style={styles.title}>{shop.name}</Text>
            <Button variant="ghost" fullWidth={false} label="Close" onPress={dismiss} />
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.details}>
            <Text variant="bodySm" color={color.neutral.inkMuted}>
              {[shop.city, formatShopDistance(shop.distanceKm)].filter(Boolean).join(" · ")}
            </Text>
            <BharosaBadge score={shop.bharosa} band={shop.band} />
            {!!shop.knownFor && <Text variant="bodySm">{shop.knownFor}</Text>}
            {paused && <Text color={color.status.attention.strong}>This shop has paused requests.</Text>}
          </ScrollView>
          {!paused && <Button label="Ask this shop" onPress={() => { selectionFeedback(); onBuildBasket(); }} />}
        </Animated.View>
        {motion && flying && flight && (
          <Animated.View pointerEvents="none" accessible={false} accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants" testID="shared-shop-pin"
            style={[styles.flight, { transform: [
              { translateX: sharedProgress.interpolate({ inputRange: [0, 1], outputRange: [flight.from.x, flight.to.x] }) },
              { translateY: sharedProgress.interpolate({ inputRange: [0, 1], outputRange: [flight.from.y, flight.to.y] }) },
            ] }]}>
            <ShopPin selected paused={paused} />
          </Animated.View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  flight: { position: "absolute", left: -shopPinSize / 2, top: -shopPinSize / 2 },
  inFlight: { opacity: 0 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(12,52,60,0.22)" },
  sheet: {
    position: "absolute", bottom: 0, alignSelf: "center", width: "100%", maxWidth: 560,
    borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.border,
    backgroundColor: color.neutral.surface, paddingHorizontal: spacing.lg,
  },
  handleZone: { height: 32, alignItems: "center", justifyContent: "center" },
  handle: { height: 4, width: 36, borderRadius: 2, backgroundColor: color.neutral.borderStrong },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  title: { flex: 1, minWidth: 0 },
  scroll: { flexShrink: 1 },
  details: { paddingBottom: spacing.md, gap: spacing.xs },
});
