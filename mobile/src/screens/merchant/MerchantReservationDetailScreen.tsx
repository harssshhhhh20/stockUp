import { ContentSkeleton } from "../../components/ContentSkeleton";
import { CustomerIcon } from "../../components/CustomerUI";
import { FadeIn } from "../../components/Motion";
import { Receipt } from "../../components/Receipt";
import { confirmationFeedback } from "../../lib/interactionFeedback";
import { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { EmptyState } from "../../components/EmptyState";
import { MerchantSurface } from "../../components/MerchantSurface";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { StatusPill } from "../../components/StatusPill";
import { OtpInput } from "../../components/OtpInput";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { OrderApi, ReservationApi } from "../../api/endpoints";
import { OrderDetail, Reservation } from "../../api/types";
import { reservationStatus } from "../../theme/statusMap";
import { useAuth } from "../../state/AuthContext";
import { color, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { ApiError } from "../../api/client";

export function MerchantReservationDetailScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { reservationId } = route.params as { reservationId: string };
  const toast = useToast();
  const { refreshMerchantState } = useAuth();

  const [loadFailed, setLoadFailed] = useState(false);
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [itemsFailed, setItemsFailed] = useState(false);
  const operation = useRef(false);
  const [otp, setOtp] = useState("");
  const [minutes,setMinutes] = useState("20");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    try {
      setReservation(await ReservationApi.detail(reservationId));
      setLoadFailed(false);
      setItemsFailed(false);
      void OrderApi.detail(reservationId).then(setOrder).catch(() => setItemsFailed(true));
    } catch {
      setLoadFailed(true);
    }
  }, [reservationId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function preparation(value: number) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    try { await ReservationApi.preparation(reservationId,value); await load(); }
    catch(e) { toast(e instanceof ApiError ? e.message : "Couldn’t update preparation.", "urgent"); }
    finally { operation.current = false; setBusy(false); }
  }
  async function complete() {
    if (operation.current || busy || otp.length !== 6 || reservation?.status !== "ACTIVE") return;
    operation.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await ReservationApi.complete(reservationId, otp);
      if (result.id !== reservationId || result.status !== "COMPLETED") {
        setError("Pickup completion is still pending. Refresh to check its status.");
        await load();
        return;
      }
      setReservation(result);
      confirmationFeedback();
      toast("Pickup completed", "positive");
      setOtp("");
      void refreshMerchantState().catch(() => undefined);
    } catch (e) {
      const message = e instanceof ApiError ? e.fieldErrors[0]?.message ?? e.message : "Couldn’t verify this pickup.";
      setError(/^invalid otp\.?$/i.test(message) ? "That code doesn't match. Ask the customer to check again." : message);
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function cancel() {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    try {
      await ReservationApi.cancel(reservationId, reason.trim());
      toast("Reservation cancelled", "info");
      await Promise.all([load(), refreshMerchantState()]);
      setShowCancel(false);
      setReason("");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't cancel", "urgent");
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  const s = reservation ? reservationStatus(reservation.status) : null;
  const isActive = reservation?.status === "ACTIVE";

  return (
    <MerchantSurface title="Pickup" subtitle={`Reservation #${reservationId.slice(0, 8).toUpperCase()}`} onBack={() => nav.goBack()}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
      <ScrollView contentContainerStyle={[styles.content, contentWidth.column]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {loadFailed && <EmptyState title="Couldn’t refresh pickup" action={<Button label="Retry" onPress={load} variant="secondary" />} />}
        {!reservation ? (
          loadFailed ? null : <ContentSkeleton label="Loading pickup" height={128} lines={3} />
        ) : (
          <>
            <Receipt title="Pickup details">
              {s ? <StatusPill status={s.status} label={reservation.status === "CUSTOMER_CANCELLED" ? "Customer cancelled" : s.label} /> : null}
              <Text variant="bodySm">Reserved {new Date(reservation.reservedAt).toLocaleString()}</Text>
              {!!reservation.storeAddress && <Text variant="bodySm">{reservation.storeAddress}</Text>}
              {!!order?.cancellationReason && <Text variant="bodySm">{order.cancellationReason}</Text>}
              {isActive && !!reservation.expiresAt && <Text variant="bodySm">Collect by {new Date(reservation.expiresAt).toLocaleString()}</Text>}
              {reservation.status === "COMPLETED" && <FadeIn duration={350} fromScale={0.85}>
                <CustomerIcon name="check" size={28} tint={color.status.positive.strong} />
              </FadeIn>}
              <Text variant="body" color={color.neutral.inkMuted} style={styles.explain}>
                {reservation.status === "PENDING_NOTIFICATION"
                  ? "A customer just reserved this. It becomes collectable in a moment."
                  : isActive
                  ? "Hold these items. Ask the customer for their 6-digit code when they arrive."
                  : reservation.status === "COMPLETED"
                  ? "Handed over. Nice work!"
                  : reservation.status === "EXPIRED"
                  ? "The customer didn't collect in time. Items are released."
                  : "This reservation was cancelled."}
              </Text>
            </Receipt>
            <Card>
              <Text variant="h3" accessibilityRole="header">Reserved items</Text>
              {!order && !itemsFailed && <ContentSkeleton label="Loading reserved items" height={50} lines={1} />}
              {itemsFailed && <Button label="Retry loading items" variant="secondary" onPress={load} />}
              {order && (order.receiptLines?.length ? order.receiptLines.map((line, index) =>
                <View key={index} style={styles.line}>
                  <Text variant="bodySm" style={styles.itemName}>{line.itemName}</Text>
                  <Text variant="bodySm" weight="bold">{line.quantity} {line.unit}</Text>
                </View>) : order.reservedItems?.length ? order.reservedItems.map((item, index) =>
                  <Text key={index} variant="bodySm">{item}</Text>) : <Text variant="bodySm">No reserved item details available.</Text>)}
            </Card>

            {isActive && <Card>
              <Text variant="h3">{reservation.readyAt ? "Ready for collection" : "Preparation"}</Text>
              {!reservation.readyAt && <>
                {reservation.estimatedReadyAt && <Text>Expected at {new Date(reservation.estimatedReadyAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</Text>}
                <TextField label="Ready in (minutes)" keyboardType="number-pad" value={minutes} onChangeText={setMinutes}/>
                <Button variant="secondary" label="Send estimate" disabled={busy || !/^\d{1,2}$/.test(minutes) || Number(minutes)<1} onPress={()=>preparation(Number(minutes))}/>
                <Button label="Mark ready for pickup" disabled={busy} onPress={()=>preparation(0)}/>
              </>}
            </Card>}
            {isActive ? (
              <Card>
                <Text variant="h3">Enter the customer's code</Text>
                <Text variant="bodySm" color={color.neutral.inkMuted}>
                  They'll show it on their phone.
                </Text>
                <View style={styles.otpWrap}>
                  <OtpInput value={otp} editable={!busy} onChange={value => { setOtp(value); setError(null); }} invalid={!!error} onSubmit={complete} />
                </View>
                {error ? (
                  <Text accessibilityRole="alert" variant="bodySm" color={color.status.urgent.strong}>
                    {error}
                  </Text>
                ) : null}
                <Button
                  label="Verify & complete collection"
                  onPress={complete}
                  compactLoading loading={busy}
                  disabled={otp.length !== 6}
                />
              </Card>
            ) : null}

            {isActive && !showCancel ? (
              <Button
                label="Can't fulfil this order"
                variant="secondary"
                onPress={() => setShowCancel(true)}
              />
            ) : null}

            {isActive && showCancel ? (
              <Card>
                <Text variant="h3">Tell the customer why</Text>
                <Text variant="bodySm" color={color.neutral.inkMuted}>
                  Cancelling lowers your Bharosa Score, and you can't cancel in the last 3 minutes.
                </Text>
                <TextField
                  label="Cancellation reason"
                  placeholder="e.g. Sold out before you arrived"
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  style={styles.reasonInput}
                />
                <Button
                  label="Confirm cancellation"
                  variant="danger"
                  onPress={cancel}
                  compactLoading loading={busy}
                  disabled={!reason.trim()}
                />
                <Button label="Keep it" variant="ghost" onPress={() => setShowCancel(false)} />
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
    </MerchantSurface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  line: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, justifyContent: "space-between" },
  itemName: { flexShrink: 1 },
  explain: { marginTop: spacing.xxs },
  otpWrap: { marginVertical: spacing.sm },
  reasonInput: {
    height: 80,
    paddingTop: spacing.sm,
    textAlignVertical: "top",
  },
  loader: { marginTop: spacing.xxl },
});
