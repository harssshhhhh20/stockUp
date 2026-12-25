import { StockUpBasketLoader } from "../../components/StockUpBasketLoader";
import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { EmptyState } from "../../components/EmptyState";
import { Text } from "../../components/Text";
import { MissedPickupCard } from "../../components/MissedPickupCard";
import { Button } from "../../components/Button";
import { StatusPill } from "../../components/StatusPill";
import { OrderReceipt, OrderReceiptActions, ReceiptField, ReceiptItems } from "../../components/OrderReceipt";
import { OrderApi } from "../../api/endpoints";
import { OrderDetail } from "../../api/types";
import { reservationStatus } from "../../theme/statusMap";
import { color, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { useAuth } from "../../state/AuthContext";
import { useReceiptOverlay } from "../../components/ReceiptOverlay";

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (!minutes) return `${remainder}s`;
  return remainder ? `${minutes}m ${remainder}s` : `${minutes}m`;
}

export function OrderDetailScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { mode } = useAuth();
  const { openNow } = useReceiptOverlay();
  const { reservationId } = route.params as { reservationId: string };
  const [{ order, failed }, setResult] = useState<{ order?: OrderDetail; failed?: boolean }>({});
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    let focused = true;
    OrderApi.detail(reservationId).then(
      (result) => { if (focused) setResult({ order: result }); },
      () => { if (focused) setResult((previous) => ({ ...previous, failed: true })); },
    );
    return () => { focused = false; };
  }, [reservationId, attempt]));

  const goBack = () => {
    if (nav.canGoBack()) nav.goBack();
    else nav.navigate("Tabs", { screen: "Orders" });
  };
  const status = order && reservationStatus(order.status);
  const collected = order?.timeline.find((event) => event.eventType === "HANDOVER_COMPLETED");

  return (
    <View style={styles.screen}>
      <AppBar title={order?.status === "COMPLETED" ? "Order receipt" : "Order details"} onBack={goBack} />
      <ScrollView scrollEnabled={!openNow} contentContainerStyle={[styles.content, contentWidth.column]} showsVerticalScrollIndicator={false}>
        {failed && <EmptyState title="Couldn’t refresh this receipt" action={
          <Button label="Retry" variant="secondary" onPress={() => setAttempt((value) => value + 1)} />
        } />}
        {order && status ? (
          <>
            <OrderReceipt key={order.reservationId} title={order.storeName} print={false}>
              <StatusPill status={status.status} label={status.label} />
              <ReceiptField label="Reservation" value={order.reservationId} />
              <ReceiptField label="Reserved at" value={new Date(order.reservedAt).toLocaleString()} />
              {collected && <ReceiptField label="Collected at" value={new Date(collected.occurredAt).toLocaleString()} />}
              <ReceiptItems order={order} />
              {order.cancellationReason && <ReceiptField label="Cancellation reason" value={order.cancellationReason} />}
              {order.responseSeconds != null && <ReceiptField label="Shop replied in" value={duration(order.responseSeconds)} />}
              {order.fulfilmentSeconds != null && <ReceiptField label="Time to collection" value={duration(order.fulfilmentSeconds)} />}
              {order.feedback && (
                <View style={styles.items}>
                  <ReceiptField label={order.feedback.verifiedPurchase ? "Verified rating" : "Rating"} value={`${order.feedback.stars} / 5`} />
                  {order.feedback.comment && <Text variant="bodySm">{order.feedback.comment}</Text>}
                </View>
              )}
            </OrderReceipt>
            {mode !== "merchant" && (
              <OrderReceiptActions onBack={goBack} onRate={order.canRate ? () => nav.navigate("RateOrder", {
                reservationId: order.reservationId,
                storeName: order.storeName,
              }) : undefined} />
            )}
            {order.status === "EXPIRED" && <MissedPickupCard id={reservationId} />}
          </>
        ) : !failed && <StockUpBasketLoader size="section" label="Loading receipt" />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.sm },
  items: { gap: spacing.xxs },
});
