import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { BroadcastRecipientSummary } from "../api/types";
import { color, frost, spacing } from "../theme/tokens";
import { relativeTime } from "../lib/relativeTime";
import { LiveTimer } from "./LiveTimer";
import { Text } from "./Text";

export function MerchantRequestRow({ request, onPress, showReceivedAt = false }: {
  request: BroadcastRecipientSummary;
  onPress: () => void;
  showReceivedAt?: boolean;
}) {
  const count = request.items.length;
  const preview = request.items.slice(0, 3).map(item => item.productName).join(" · ");
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.summary}>
        <Text variant="h3">{request.status === "PENDING" ? "New request" : "Opened request"} · {count} {count === 1 ? "item" : "items"}</Text>
        <Text variant="bodySm" color={color.neutral.inkMuted} numberOfLines={2}>
          {preview}{count > 3 ? ` +${count - 3} more` : ""}
        </Text>
        {showReceivedAt && <Text variant="caption" color={color.neutral.inkMuted}>Received {relativeTime(request.createdAt)}</Text>}
      </View>
      <View style={styles.action}>
        <LiveTimer expiresAt={request.basketExpiresAt} />
        <Text variant="bodySm" weight="bold" color={color.neutral.ink}>Reply</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 70, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs, padding: spacing.sm, borderBottomWidth: 1, borderBottomColor: color.neutral.border, backgroundColor: frost.header },
  summary: { flex: 1, minWidth: 0, gap: spacing.xxs },
  action: { alignItems: "flex-end", flexShrink: 1, gap: spacing.xxs },
  pressed: { backgroundColor: color.brand[100] },
});
