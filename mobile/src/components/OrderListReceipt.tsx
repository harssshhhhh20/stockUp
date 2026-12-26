import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Reservation } from "../api/types";
import { freshMarket } from "../theme/customerHome";
import { reservationStatus } from "../theme/statusMap";
import { color, radius, spacing } from "../theme/tokens";
import { CustomerIcon } from "./CustomerUI";
import { ReceiptEdge } from "./ReceiptEdge";
import { StatusPill } from "./StatusPill";
import { TabIcon } from "./TabIcon";
import { Text } from "./Text";

export function OrderListReceipt({ order, merchant, onPress }: {
  order: Reservation; merchant: boolean; onPress: () => void;
}) {
  const status = reservationStatus(order.status);
  const completed = order.status === "COMPLETED";
  const date = new Date(order.reservedAt);
  const dateLabel = date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const timeLabel = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const paper = completed ? freshMarket.paper : color.neutral.surface;
  return <Pressable accessibilityRole="button"
    accessibilityLabel={`${order.storeName}, ${status.label}, reserved ${dateLabel} at ${timeLabel}`}
    accessibilityHint={completed && !merchant ? "Opens receipt" : "Opens order details"}
    onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
    <View style={[styles.paper, { backgroundColor: paper }, completed && !merchant && styles.tear]}>
      <View style={styles.row}>
        <TabIcon route="Shops" color={color.brand[600]} focused={false} />
        <Text variant="h3" style={styles.grow}>{merchant ? `Pickup ${order.id.slice(0, 8)}` : order.storeName}</Text>
      </View>
      <View style={styles.row}>
        <View style={styles.grow}><StatusPill status={status.status} label={status.label} /></View>
        <Text variant="bodySm" color={color.neutral.inkMuted}>{dateLabel}</Text>
      </View>
      <Text variant="bodySm" color={color.neutral.inkMuted}>Reserved {timeLabel}</Text>
      {merchant && order.status === "ACTIVE" && <>
        {!!order.expiresAt && <Text variant="bodySm">Collect by {new Date(order.expiresAt).toLocaleString()}</Text>}
        <View style={styles.row}>
          <Text variant="bodySm" weight="bold" style={styles.grow}>Verify collection</Text>
          <CustomerIcon name="arrow" size={16} />
        </View>
      </>}
      {!merchant && <View style={[styles.row, styles.action]}>
        <CustomerIcon name="receipt" size={17} />
        <Text variant="bodySm" weight="bold" style={styles.grow}>{completed ? "View receipt" : "View details"}</Text>
        <CustomerIcon name="arrow" size={16} />
      </View>}
    </View>
    {completed && !merchant && <ReceiptEdge fill={paper} outline={color.neutral.border} />}
  </Pressable>;
}
const styles = StyleSheet.create({
  paper: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.xs, borderRadius: radius.lg,
    borderWidth: 1, borderColor: color.neutral.border },
  tear: { borderBottomWidth: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  grow: { flex: 1, minWidth: 0 },
  action: { minHeight: 37, paddingTop: spacing.xxs, borderTopWidth: 1, borderStyle: "dashed", borderColor: color.neutral.border },
  pressed: { opacity: 0.78 },
});
