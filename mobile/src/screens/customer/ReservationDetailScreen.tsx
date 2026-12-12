import React, { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { EmptyState, ListSkeleton } from "../../components/EmptyState";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { MissedPickupCard } from "../../components/MissedPickupCard";
import { Button } from "../../components/Button";
import { StatusPill } from "../../components/StatusPill";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { ReservationApi } from "../../api/endpoints";
import { Reservation } from "../../api/types";
import { reservationStatus } from "../../theme/statusMap";
import { color, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { ApiError } from "../../api/client";
import { openDirections } from "../../lib/directions";
import { useCountdown } from "../../lib/useCountdown";
import { LiveTimer } from "../../components/LiveTimer";

/** Statuses where the shopper has no reason to walk anywhere. */
const TERMINAL: string[] = [
  "COMPLETED",
  "EXPIRED",
  "MERCHANT_CANCELLED",
  "CUSTOMER_CANCELLED",
];

export function ReservationDetailScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { reservationId } = route.params as { reservationId: string };
  const toast = useToast();

  const [loadFailed, setLoadFailed] = useState(false);
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);

  const load = useCallback(async () => {
    try {
      setReservation(await ReservationApi.detail(reservationId));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [reservationId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const active = reservation?.status === "ACTIVE";
  useFocusEffect(useCallback(()=>{
    if (!active) return;
    const timer=setInterval(load,10000);
    return ()=>clearInterval(timer);
  },[active,load]));
  async function cancel() {
    setCancelling(true);
    try {
      await ReservationApi.cancel(reservationId, reason.trim());
      toast("Reservation cancelled", "info");
      await load();
      setShowCancel(false);
      setReason("");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't cancel", "urgent");
    } finally {
      setCancelling(false);
    }
  }

  const s = reservation ? reservationStatus(reservation.status) : null;

  /**
   * The shop is told about this order two minutes after it's placed. Until then
   * the customer can call it off; after, the shopkeeper has already started
   * setting things aside. That window is the countdown beside the button.
   */
  const cancelWindow = useCountdown(reservation?.cancellableUntil);
  const windowClosed = cancelWindow != null && cancelWindow <= 0;
  const canCancel = reservation?.status === "PENDING_NOTIFICATION";

  /**
   * The server brings the reservation live on read once the window has passed,
   * so one refetch is normally enough. We retry a few times anyway: the phone's
   * clock and the server's rarely agree to the second, and firing a moment
   * early would otherwise leave the screen showing "confirming" with no code
   * and nothing left to trigger another look.
   */
  useEffect(() => {
    if (!canCancel || !windowClosed) return;

    let attempts = 0;
    let cancelled = false;

    const tick = async () => {
      if (cancelled) return;
      attempts += 1;
      await load();
      if (!cancelled && attempts < 5) timer = setTimeout(tick, 2000);
    };

    let timer = setTimeout(tick, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canCancel, windowClosed, load]);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
      <AppBar
        title="Your pickup"
        subtitle={reservation?.storeName}
        onBack={() => nav.goBack()}
      />
      <ScrollView contentContainerStyle={[styles.content, contentWidth.column]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {loadFailed && <EmptyState title="Couldn’t refresh pickup" action={<Button label="Retry" onPress={load} variant="secondary" />} />}
        {!reservation ? (
          loadFailed ? null : <ListSkeleton label="Loading pickup" />
        ) : (
          <>
            {reservation.status==="ACTIVE" && <Card style={styles.otpCard}>
              <Text variant="h3" accessibilityRole="header">{reservation.readyAt ? "Ready for pickup" : reservation.estimatedReadyAt ? "Preparing your order" : "Pickup confirmed"}</Text>
              {!reservation.readyAt && reservation.estimatedReadyAt && <Text variant="bodySm">Expected at {new Date(reservation.estimatedReadyAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</Text>}
              <Text variant="caption">Pickup code</Text>
              <Text selectable adjustsFontSizeToFit numberOfLines={1} style={styles.otpValue}>{reservation.otp ?? "—"}</Text>
            </Card>}
            {reservation.status !== "ACTIVE" && <Card>
              {s ? <StatusPill status={s.status} label={s.label} /> : null}
              <Text variant="body" color={color.neutral.inkMuted} style={styles.explain}>
                {reservation.status === "PENDING_NOTIFICATION"
                  ? "The shop hasn't been told yet — you can still change your mind."
                  : reservation.status === "COMPLETED"
                  ? "Picked up. Thanks for shopping local!"
                  : reservation.status === "EXPIRED"
                  ? "This reservation ran out of time and the shop released it."
                  : "This reservation was cancelled."}
              </Text>
            </Card>}

            {!TERMINAL.includes(reservation.status) ? (
              <Card>
                <Text variant="caption" color={color.neutral.inkMuted}>
                  Collect from
                </Text>
                <Text variant="h3">{reservation.storeName}</Text>
                {reservation.storeAddress ? (
                  <Text variant="bodySm" color={color.neutral.inkMuted}>
                    {reservation.storeAddress}
                  </Text>
                ) : null}
                {reservation.expiresAt && <Text weight="bold">Collect by {new Date(reservation.expiresAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</Text>}
                <Button
                  label="Directions"
                  variant="secondary"
                  onPress={async () => {
                    const opened = await openDirections({
                      name: reservation.storeName,
                      address: reservation.storeAddress,
                      latitude: reservation.storeLatitude,
                      longitude: reservation.storeLongitude,
                    });
                    if (!opened) {
                      toast("No address on file for this shop yet.", "attention");
                    }
                  }}
                  style={styles.directions}
                />
              </Card>
            ) : null}

            {reservation.status === "EXPIRED" && <MissedPickupCard id={reservationId} />}

            {canCancel && !showCancel ? (
              <Card>
                <View style={styles.rowBetween}>
                  <Text variant="caption" color={color.neutral.inkMuted}>
                    Changed your mind?
                  </Text>
                  {reservation.cancellableUntil && !windowClosed ? (
                    <LiveTimer expiresAt={reservation.cancellableUntil} label="until" />
                  ) : null}
                </View>
                <Text variant="bodySm" color={color.neutral.inkMuted}>
                  {windowClosed
                    ? "The shop has been told about this order, so it can't be called off here. Ask them at the counter."
                    : "Call it off now and the shop never hears about it."}
                </Text>
                <Button
                  label="Cancel this reservation"
                  variant="secondary"
                  onPress={() => setShowCancel(true)}
                  disabled={windowClosed}
                  style={styles.cancelBtn}
                />
              </Card>
            ) : null}

            {canCancel && showCancel ? (
              <Card>
                <Text variant="h3">Why are you cancelling?</Text>
                <Text variant="bodySm" color={color.neutral.inkMuted}>
                  The shop hasn't been told about this order yet, so nobody is left
                  waiting. The reason is just for your own records.
                </Text>
                <TextField
                  placeholder="e.g. Found it closer to home"
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  style={styles.reasonInput}
                />
                <Button
                  label="Confirm cancellation"
                  variant="danger"
                  onPress={cancel}
                  loading={cancelling}
                  disabled={!reason.trim()}
                />
                <Button label="Keep it" variant="ghost" onPress={() => setShowCancel(false)} />
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: color.neutral.background },
  content: {
    padding: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  explain: {
    marginTop: spacing.xxs,
  },
  otpCard: {
    backgroundColor: color.brand[100],
    borderColor: color.brand[100],
    paddingVertical: spacing.md,
  },
  otpHint: { textAlign: "center", marginTop: spacing.xs },
  otpValue: {
    fontFamily: "JetBrainsMono_700Bold",
    fontSize: 40,
    lineHeight: 50,
    letterSpacing: 6,
    color: color.brand[700],
    marginVertical: spacing.xs,
  },
  reasonInput: {
    height: 80,
    paddingTop: spacing.sm,
    textAlignVertical: "top",
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  directions: { marginTop: spacing.sm },
  cancelBtn: { marginTop: spacing.sm },
  loader: {
    marginTop: spacing.xxl,
  },
});
