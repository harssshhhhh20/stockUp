import { StockUpBasketLoader } from "./StockUpBasketLoader";
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, BackHandler, findNodeHandle, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { BlurTargetView, BlurView } from "expo-blur";
import Svg, { Pattern, Defs, Rect, Circle } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { OrderDetail, Reservation } from "../api/types";
import { OrderApi } from "../api/endpoints";
import { color, radius, spacing } from "../theme/tokens";
import { useOpaqueMaterials } from "../theme/materials";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { reservationStatus } from "../theme/statusMap";
import { Button } from "./Button";
import { Text } from "./Text";
import { ReceiptField, ReceiptItems } from "./OrderReceipt";
import { StatusPill } from "./StatusPill";
import { ReceiptEdge } from "./ReceiptEdge";
import { BrandLogo } from "./BrandLogo";
import { CustomerIcon } from "./CustomerUI";
import { freshMarket } from "../theme/customerHome";
import { MissedPickupCard } from "./MissedPickupCard";

type Bounds = { x: number; y: number; width: number; height: number };
type ReceiptRequest = {
  reservation: Reservation;
  origin?: Bounds;
  detail?: OrderDetail;
  confirmed?: boolean;
  onRate?: (order: OrderDetail) => void;
};
type Surface = React.ComponentRef<typeof View>;
type Entry = { order?: OrderDetail; failed?: boolean };
const Context = createContext<{ open: (request: ReceiptRequest, beforeDisplay?: () => Promise<void>) => boolean; openNow: boolean }>({
  open: () => false, openNow: false,
});

export function useReceiptOverlay() {
  return useContext(Context);
}

export function ReceiptOverlayHost({ children }: React.PropsWithChildren) {
  const motion = useMotionEnabled();
  const [request, setRequest] = useState<ReceiptRequest>();
  const target = useRef<Surface>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const opening = useRef<symbol | null>(null);
  const openNow = !!request;
  useEffect(() => () => { opening.current = null; }, []);
  const open = useCallback((next: ReceiptRequest, beforeDisplay?: () => Promise<void>) => {
    if (opening.current) return false;
    const ticket = Symbol();
    opening.current = ticket;
    if (Platform.OS === "web") trigger.current = document.activeElement as HTMLElement | null;
    const display = () => { if (opening.current === ticket) setRequest(next); };
    if (beforeDisplay) {
      void beforeDisplay().then(display, () => {
        if (opening.current === ticket) opening.current = null;
      });
    } else display();
    return true;
  }, []);
  const close = useCallback((after?: () => void) => {
    const opener = trigger.current;
    trigger.current = null;
    requestAnimationFrame(() => {
      if (after) after();
      else opener?.focus();
      opening.current = null;
    });
    setRequest(undefined);
  }, []);
  useLayoutEffect(() => {
    if (Platform.OS !== "web") return;
    const element = target.current as unknown as HTMLElement | null;
    if (element) element.inert = openNow;
  }, [openNow]);

  return (
    <Context.Provider value={{ open, openNow }}>
      <View style={styles.host}>
        <BlurTargetView ref={target} style={styles.host} pointerEvents={openNow ? "none" : "auto"}
          accessibilityElementsHidden={openNow} importantForAccessibility={openNow ? "no-hide-descendants" : "auto"}>
          {children}
        </BlurTargetView>
        {request && <ReceiptOverlay request={request} target={target} close={close} motion={motion} />}
      </View>
    </Context.Provider>
  );
}

function ReceiptOverlay({ request, target, close, motion }: {
  request: ReceiptRequest;
  target: React.RefObject<Surface | null>;
  close: (after?: () => void) => void;
  motion: boolean;
}) {
  const opaque = useOpaqueMaterials() && Platform.OS !== "android";
  const insets = useSafeAreaInsets();
  const frame = useRef<Surface>(null);
  const dialog = useRef<Surface>(null);
  const closing = useRef(false);
  const hasOpened = useRef(false);
  const reveal = useRef(new Animated.Value(1)).current;
  const [bounds, setBounds] = useState<Bounds>();
  const row = request.reservation;
  const [entry, setEntry] = useState<Entry>(() => ({ order: request.detail }));
  const [paperHeight, setPaperHeight] = useState(320);
  const [controlsHeight, setControlsHeight] = useState(50);
  const order = entry.order;
  const pageWidth = Math.min(448, (bounds?.width ?? 320) - 32);
  const safeTop = Math.max(insets.top, 16);
  const safeBottom = Math.max(insets.bottom, 16);
  const visiblePaper = Math.min(paperHeight, Math.max(1,
    (bounds?.height ?? 600) - safeTop - safeBottom - controlsHeight - actionGap - edgeHeight));
  const measured = Boolean(bounds);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (request.detail) return;
    let current = true;
    OrderApi.detail(row.id).then(
      result => { if (current) setEntry({ order: result }); },
      () => { if (current) setEntry({ failed: true }); },
    );
    return () => { current = false; };
  }, [attempt, request.detail, row.id]);

  useLayoutEffect(() => {
    if (!motion || !measured || hasOpened.current || closing.current) return;
    hasOpened.current = true;
    reveal.setValue(0);
    const print = Animated.timing(reveal, { toValue: 1,
      duration: motionTokens.print,
      easing: motionTokens.printEase,
      useNativeDriver: motionTokens.native, isInteraction: false });
    print.start();
    return () => { print.stop(); if (!closing.current) reveal.setValue(1); };
  }, [measured, motion, reveal]);

  const dismiss = useCallback((after?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    if (!motion) { close(after); return; }
    reveal.stopAnimation();
    Animated.timing(reveal, { toValue: 0, duration: motionTokens.exit, easing: motionTokens.ease,
      useNativeDriver: motionTokens.native, isInteraction: false }).start(({ finished }) => { if (finished) close(after); });
  }, [close, motion, reveal]);
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => { dismiss(); return true; });
    if (Platform.OS === "web") (dialog.current as unknown as HTMLElement | null)?.focus();
    else {
      const handle = findNodeHandle(dialog.current);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }
    return () => listener.remove();
  }, [dismiss]);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); dismiss(); }
      if (event.key === "Tab") {
        const node = dialog.current as unknown as HTMLElement | null;
        const controls = node?.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], [tabindex='0']");
        if (!controls?.length) return;
        const boundary = event.shiftKey ? controls[0] : controls[controls.length - 1];
        if (document.activeElement === boundary) {
          event.preventDefault();
          (event.shiftKey ? controls[controls.length - 1] : controls[0]).focus();
        }
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [dismiss]);

  const origin = request.origin;
  const dx = origin && bounds ? origin.x + origin.width / 2 - (bounds.x + bounds.width / 2) : 0;
  const dy = origin && bounds ? origin.y + origin.height / 2 - (bounds.y + bounds.height / 2) : 5;
  const scale = origin ? Math.max(0.9, Math.min(0.99, origin.width / pageWidth)) : 0.99;
  // Settle the overlay early while the paper continues feeding through the window.
  const overlayProgress = reveal.interpolate({
    inputRange: [0, 0.12], outputRange: [0, 1], extrapolate: "clamp",
  });
  const paperTravel = visiblePaper * 0.92;
  const directRate = order?.canRate && request.onRate ? () => dismiss(() => request.onRate?.(order)) : undefined;

  return (
    <View ref={frame} onLayout={({ nativeEvent: { layout } }) => {
      frame.current?.measureInWindow((x, y) => setBounds({ x, y, width: layout.width, height: layout.height }));
    }} style={styles.overlay} accessibilityViewIsModal testID="receipt-overlay">
      {!opaque && <BlurView style={StyleSheet.absoluteFill} blurTarget={target} intensity={26}
        blurMethod="dimezisBlurViewSdk31Plus" tint="light" pointerEvents="none" />}
      <Animated.View style={[StyleSheet.absoluteFill, opaque ? styles.opaque : styles.dimmer, { opacity: measured ? overlayProgress : 0 }]}
        pointerEvents="none" />
      <View style={[styles.stage, { paddingTop: safeTop, paddingBottom: safeBottom }]}>
        <Animated.View ref={dialog} role={Platform.OS === "web" ? "dialog" : undefined}
          aria-modal={Platform.OS === "web" ? true : undefined} tabIndex={Platform.OS === "web" ? -1 : undefined}
          accessibilityLabel="Order receipt" style={[styles.dialog, {
            opacity: measured ? overlayProgress : 0,
            transform: [
              { translateX: overlayProgress.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] }) },
              { translateY: overlayProgress.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) },
              { scale: overlayProgress.interpolate({ inputRange: [0, 1], outputRange: [scale, 1] }) },
            ],
          }]}>
          <View style={styles.printWindow}>
            <Animated.View style={{ transform: [{
              translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [-paperTravel, 0] }),
            }] }} pointerEvents="box-none">
              <ScrollView testID="receipt-scroll" showsVerticalScrollIndicator nestedScrollEnabled
                style={{ height: visiblePaper }} keyboardShouldPersistTaps="handled">
                <View onLayout={({ nativeEvent: { layout: { height } } }) => setPaperHeight(height)}>
                  <ReceiptPaper confirmed={request.confirmed} reservation={row} entry={entry}
                    retry={() => { setEntry({}); setAttempt(value => value + 1); }} />
                </View>
              </ScrollView>
              <ReceiptEdge fill={paper} />
            </Animated.View>
          </View>
          <Animated.View onLayout={({ nativeEvent }) => setControlsHeight(nativeEvent.layout.height)}
            style={{ opacity: overlayProgress }}>
            <ReceiptModalActions onDone={() => dismiss()} onRate={directRate} rated={Boolean(order?.feedback)} opaque={opaque} />
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

function ReceiptPaper({ reservation, entry, retry, confirmed = false }: { reservation: Reservation; entry?: Entry; retry: () => void; confirmed?: boolean }) {
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const order = entry?.order;
  const status = reservationStatus(order?.status === "PENDING_NOTIFICATION"
    ? reservation.status
    : order?.status ?? reservation.status);
  const collected = order?.timeline.find((item) => item.eventType === "HANDOVER_COMPLETED");
  const ready = reservation.status === "ACTIVE" && reservation.readyAt;
  return (
    <View testID="receipt-paper">
      <ReceiptEdge fill={paper} bottom={false} />
      <View style={styles.paper}>
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
          <Defs><Pattern id={id} width={17} height={13} patternUnits="userSpaceOnUse">
            <Circle cx={4} cy={4} r={0.45} fill="#B1A486" opacity={0.26} />
            <Circle cx={13} cy={9} r={0.35} fill="#B1A486" opacity={0.2} />
          </Pattern></Defs>
          <Rect width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
        <View style={styles.masthead}>
          <BrandLogo variant="lockup" size={29} />
        </View>
        <View style={styles.shop}>
          {confirmed && <ReceiptSuccess />}
          <Text variant="h2" accessibilityRole="header">{order?.storeName ?? reservation.storeName}</Text>
          {!!reservation.storeAddress && <Text variant="bodySm" color={color.neutral.inkMuted} style={styles.centerText}>{reservation.storeAddress}</Text>}
          <View><StatusPill status={status.status} label={ready ? "Ready for pickup" : status.label} /></View>
        </View>
        <View style={styles.rule} />
        {reservation.status === "ACTIVE" && reservation.otp && <ReceiptField label="Pickup code" value={reservation.otp} />}
        {reservation.status === "ACTIVE" && reservation.expiresAt && <ReceiptField label="Collect by" value={new Date(reservation.expiresAt).toLocaleString()} />}
        <ReceiptField label="Reservation" value={reservation.id} />
        <ReceiptField label="Reserved at" value={new Date(reservation.reservedAt).toLocaleString()} />
        {collected && <ReceiptField label="Collected at" value={new Date(collected.occurredAt).toLocaleString()} />}
        <View style={styles.rule} />
        {entry?.failed ? <Button label="Retry receipt details" variant="secondary" onPress={retry} /> : order ? (
          <>
            <ReceiptItems order={order} />
            {order.cancellationReason && <ReceiptField label="Cancellation reason" value={order.cancellationReason} />}
            {order.feedback && <ReceiptField label="Your rating" value={`${order.feedback.stars} / 5`} />}
            {order.status === "EXPIRED" && <MissedPickupCard id={reservation.id} />}
          </>
        ) : <StockUpBasketLoader size="inline" label="Loading receipt details" />}
      </View>
    </View>
  );
}

function ReceiptSuccess() {
  const motion = useMotionEnabled();
  const value = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!motion) return;
    value.setValue(0);
    const animation = Animated.timing(value, { toValue: 1, duration: motionTokens.shared,
      easing: motionTokens.ease, useNativeDriver: motionTokens.native, isInteraction: false });
    animation.start();
    return () => { animation.stop(); value.setValue(1); };
  }, [motion, value]);
  return <Animated.View style={[styles.confirmed, {
    opacity: value, transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
  }]}><CustomerIcon name="check" tint={color.status.positive.strong} /></Animated.View>;
}

function ReceiptModalActions({ onDone, onRate, rated, opaque }: { onDone: () => void; onRate?: () => void; rated: boolean; opaque: boolean }) {
  return (
    <View style={styles.actions}>
      <ReceiptAction label="Done" onPress={onDone} opaque={opaque} />
      <ReceiptAction label={rated ? "Rated" : "Rate"} onPress={onRate} opaque={opaque} />
    </View>
  );
}

function ReceiptAction({ label, onPress, opaque }: { label: string; onPress?: () => void; opaque: boolean }) {
  const motion = useMotionEnabled();
  const scale = useRef(new Animated.Value(1)).current;
  const press = (toValue: number) => {
    if (!motion) return;
    Animated.timing(scale, { toValue, duration: motionTokens.press, useNativeDriver: motionTokens.native, isInteraction: false }).start();
  };
  return (
    <Animated.View style={[styles.actionWidth, { transform: [{ scale: motion ? scale : 1 }] }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !onPress }} disabled={!onPress}
        onPress={onPress} onPressIn={() => press(0.99)} onPressOut={() => press(1)}
        style={({ pressed }) => [styles.action, opaque && styles.opaqueAction, pressed && styles.pressed]}>
        <Text weight="bold" color={onPress ? color.neutral.ink : color.neutral.inkMuted} style={styles.centerText}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const paper = freshMarket.paper;
const actionGap = 20;
const edgeHeight = 6;
const styles = StyleSheet.create({
  host: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 25 },
  dimmer: { backgroundColor: "rgba(7, 32, 33, 0.64)" },
  opaque: { backgroundColor: "#294746" },
  stage: { flex: 1, paddingHorizontal: 16, justifyContent: "center", alignItems: "center" },
  dialog: { width: "100%", maxWidth: 448, gap: actionGap },
  printWindow: { overflow: "hidden" },
  paper: { backgroundColor: paper, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs },
  masthead: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.xs, marginBottom: spacing.xs },
  confirmed: { width: 38, height: 38, borderRadius: radius.pill, alignItems: "center", justifyContent: "center",
    backgroundColor: color.status.positive.soft },
  shop: { alignItems: "center", gap: spacing.xs, marginBottom: spacing.xs },
  rule: { borderBottomWidth: 1, borderStyle: "dashed", borderColor: color.neutral.borderStrong, marginVertical: spacing.xs },
  centerText: { textAlign: "center" },
  actions: { flexDirection: "row", gap: spacing.xs },
  actionWidth: { flex: 1, minWidth: 0 },
  action: { minHeight: 50, alignItems: "center", justifyContent: "center", padding: spacing.xs,
    borderRadius: radius.md, borderWidth: 1, borderColor: "rgba(255,255,255,0.78)", backgroundColor: "rgba(244,251,247,0.86)" },
  opaqueAction: { backgroundColor: color.neutral.surface },
  pressed: { backgroundColor: color.neutral.surface },
});
