import { StockUpBasketLoader } from "../../components/StockUpBasketLoader";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import { EmptyState } from "../../components/EmptyState";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { StatusPill } from "../../components/StatusPill";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { OrderReceipt, OrderReceiptActions, ReceiptField, ReceiptItems } from "../../components/OrderReceipt";
import { ReservationSignalHost } from "../../components/ReservationSignal";
import { useReceiptOverlay } from "../../components/ReceiptOverlay";
import { OrderApi, ReservationApi } from "../../api/endpoints";
import { OrderDetail, Reservation } from "../../api/types";
import { reservationStatus } from "../../theme/statusMap";
import { color, font, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { ApiError } from "../../api/client";
import { openDirections } from "../../lib/directions";
import { useCountdown } from "../../lib/useCountdown";
import { LiveTimer } from "../../components/LiveTimer";

export function ReservationDetailScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const focused = useIsFocused();
  const { open, openNow } = useReceiptOverlay();
  const { reservationId, initialReservation, showConfirmation, promptCancel } = route.params as {
    reservationId: string;
    initialReservation?: Reservation;
    showConfirmation?: boolean;
    promptCancel?: boolean;
  };
  const toast = useToast();

  const [loadFailed, setLoadFailed] = useState(false);
  const [reservation, setReservation] = useState<Reservation | null>(initialReservation ?? null);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const cancellationInFlight = useRef(false);
  const latestRead = useRef(0);
  const [reason, setReason] = useState("");
  const [showCancel, setShowCancel] = useState(Boolean(promptCancel));
  const [showSignal, setShowSignal] = useState(Boolean(showConfirmation));
  const wasPending = useRef(initialReservation?.status === "PENDING_NOTIFICATION");
  const printedStatus = useRef<Reservation["status"] | null>(null);

  const load = useCallback(async () => {
    const read = ++latestRead.current;
    try {
      const result = await ReservationApi.detail(reservationId);
      if (read !== latestRead.current) return;
      setReservation(result);
      setLoadFailed(false);
    } catch {
      if (read === latestRead.current) setLoadFailed(true);
    }
  }, [reservationId]);

  useFocusEffect(useCallback(() => {
    let focusActive = true;
    load();
    OrderApi.detail(reservationId).then((result) => {
      if (focusActive) setOrder(result);
    }).catch(() => {});
    return () => {
      focusActive = false;
      latestRead.current++;
    };
  }, [load, reservationId]));

  const status = reservation?.status;
  const pending = status === "PENDING_NOTIFICATION";
  const active = status === "ACTIVE";
  const cancelWindow = useCountdown(reservation?.cancellableUntil);
  const windowClosed = cancelWindow != null && cancelWindow <= 0;
  const canCancel = pending && Boolean(reservation?.cancellableUntil) && !windowClosed;
  const terminal = Boolean(status && !pending && !active);
  const viewReceipt = useCallback((pickup: Reservation, confirmed = false) => {
    open({
      rows: [pickup], index: 0, confirmed,
      detail: order?.status === pickup.status && pickup.status === "ACTIVE" ? order : undefined,
      onRate: (result) => nav.navigate("RateOrder", { reservationId: result.reservationId, storeName: result.storeName }),
    });
  }, [open, order, nav]);

  useEffect(() => {
    if (!focused || !reservation || openNow) return;
    if (pending) {
      wasPending.current = true;
      return;
    }
    if (terminal && reservation.status !== "COMPLETED") {
      nav.replace("OrderDetail", { reservationId });
      return;
    }
    const shouldPrint = reservation.status === "COMPLETED" || (active && wasPending.current);
    if (!shouldPrint || printedStatus.current === reservation.status) return;
    printedStatus.current = reservation.status;
    viewReceipt(reservation, true);
  }, [active, pending, terminal, focused, nav, reservationId, reservation, openNow, viewReceipt]);

  useEffect(() => {
    if (!focused || (!active && !(pending && windowClosed))) return;
    if (pending) load();
    const timer = setInterval(load, pending ? 1500 : 5000);
    return () => clearInterval(timer);
  }, [focused, active, pending, windowClosed, load]);

  async function cancel() {
    const deadline = reservation?.cancellableUntil;
    if (!deadline || Date.now() >= Date.parse(deadline) || cancellationInFlight.current) return;
    cancellationInFlight.current = true;
    setCancelling(true);
    try {
      const cancelled = await ReservationApi.cancel(reservationId, reason.trim());
      latestRead.current++;
      setReservation(cancelled);
      toast("Reservation cancelled", "info");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't cancel", "urgent");
      await load();
    } finally {
      cancellationInFlight.current = false;
      setCancelling(false);
    }
  }

  const goBack = () => {
    if (nav.canGoBack()) nav.goBack();
    else nav.navigate("Tabs", { screen: "Orders" });
  };
  const signal = focused && showSignal && pending && !loadFailed ? {
    shopName: reservation?.storeName,
    cancelUntil: canCancel ? reservation?.cancellableUntil ?? undefined : undefined,
    onView: () => setShowSignal(false),
    onCancel: canCancel ? () => {
      setShowCancel(true);
      setShowSignal(false);
    } : undefined,
  } : undefined;
  const pill = reservation && reservationStatus(reservation.status);

  return (
    <ReservationSignalHost signal={signal}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <AppBar title="Your pickup" onBack={goBack} />
        <ScrollView scrollEnabled={!openNow} contentContainerStyle={[styles.content, contentWidth.column]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {loadFailed && <EmptyState title="Couldn’t refresh pickup" action={<Button label="Retry" onPress={load} variant="secondary" />} />}
          {reservation && pill && (!terminal || status === "COMPLETED") ? (
            <>
              {pending && (
                <Card>
                  {canCancel && reservation.cancellableUntil && <View style={styles.timer}>
                    <Text variant="bodySm">Time left to cancel</Text>
                    <LiveTimer expiresAt={reservation.cancellableUntil} />
                  </View>}
                  {canCancel && showCancel ? (
                    <>
                      <Text variant="h3">Why are you cancelling?</Text>
                      <TextField
                        accessibilityLabel="Cancellation reason"
                        placeholder="e.g. Found it closer to home"
                        value={reason}
                        onChangeText={setReason}
                        multiline
                        style={styles.reasonInput}
                      />
                      <Button label="Confirm cancellation" variant="danger" onPress={cancel}
                        loading={cancelling} disabled={!reason.trim()} />
                      <Button label="Keep reservation" variant="ghost" onPress={() => setShowCancel(false)} />
                    </>
                  ) : canCancel ? (
                    <Button label="Cancel this reservation" variant="secondary" onPress={() => setShowCancel(true)} />
                  ) : (
                    <Text variant="bodySm">The cancellation window has closed. Check back here for your pickup code.</Text>
                  )}
                </Card>
              )}
              <OrderReceipt title={reservation.storeName} print={false}>
                <StatusPill status={pill.status} label={reservation.readyAt ? "Ready for pickup" : pill.label} />
                {reservation.otp && <View>
                  <Text variant="caption">Pickup code</Text>
                  <Text selectable adjustsFontSizeToFit numberOfLines={1} style={styles.otp}>{reservation.otp}</Text>
                </View>}
                {reservation.storeAddress ? <ReceiptField label="Pickup address" value={reservation.storeAddress} /> : null}
                <ReceiptField label="Reservation" value={reservationId} />
                <ReceiptField label="Reserved at" value={new Date(reservation.reservedAt).toLocaleString()} />
                {reservation.estimatedReadyAt && !reservation.readyAt && (
                  <ReceiptField label="Expected ready at" value={new Date(reservation.estimatedReadyAt).toLocaleString()} />
                )}
                {reservation.expiresAt && <ReceiptField label="Collect by" value={new Date(reservation.expiresAt).toLocaleString()} />}
                {order && <ReceiptItems order={order} />}
              </OrderReceipt>
              {!pending && <Button label="View receipt" variant="secondary" onPress={() => viewReceipt(reservation)} />}
              <OrderReceiptActions onBack={goBack} />
              {!terminal && <Button label="Directions" variant="secondary" onPress={async () => {
                const opened = await openDirections({
                  name: reservation.storeName, address: reservation.storeAddress,
                  latitude: reservation.storeLatitude, longitude: reservation.storeLongitude,
                });
                if (!opened) toast("No address on file for this shop yet.", "attention");
              }} />}
            </>
          ) : !loadFailed && <StockUpBasketLoader size="section" label="Loading pickup" />}
        </ScrollView>
      </KeyboardAvoidingView>
    </ReservationSignalHost>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.sm },
  otp: { fontFamily: font.mono.bold, fontSize: 40, lineHeight: 50, letterSpacing: 6, color: color.brand[700] },
  reasonInput: { height: 80, paddingTop: spacing.sm, textAlignVertical: "top" },
  timer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
});
