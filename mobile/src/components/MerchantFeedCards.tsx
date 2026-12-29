import { useEffect, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import type { AppNotification, Reservation } from "../api/types";
import { relativeTime } from "../lib/relativeTime";
import { reservationStatus } from "../theme/statusMap";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, radius, spacing } from "../theme/tokens";
import { CustomerIcon } from "./CustomerUI";
import { PressableScale } from "./Motion";
import { StatusPill } from "./StatusPill";
import { TabIcon } from "./TabIcon";
import { Text } from "./Text";

export function MerchantPickupCard({ pickup, onPress }: { pickup: Reservation; onPress: () => void }) {
  const status = reservationStatus(pickup.status);
  const active = pickup.status === "ACTIVE";
  const label = active ? (pickup.readyAt ? "Ready for pickup" : "Awaiting collection")
    : pickup.status === "CUSTOMER_CANCELLED" ? "Customer cancelled" : status.label;
  return <PressableScale onPress={onPress} scaleTo={0.98} style={styles.card}
    accessibilityHint="Opens pickup details">
    <View style={styles.icon}><TabIcon route="You" focused={false} color={color.neutral.ink} /></View>
    <View style={styles.copy}>
      <View style={styles.heading}>
        <Text variant="body" weight="bold">#{pickup.id.slice(0, 8).toUpperCase()}</Text>
        <StatusPill status={active ? "attention" : status.status} label={label} />
      </View>
      <Text variant="bodySm" color={color.neutral.inkMuted}>Reserved {new Date(pickup.reservedAt).toLocaleString()}</Text>
      {active && pickup.expiresAt && <Text variant="bodySm">Collect by {new Date(pickup.expiresAt).toLocaleString()}</Text>}
    </View>
    <CustomerIcon name="arrow" size={16} />
  </PressableScale>;
}

export function merchantNotificationCategory(type: AppNotification["type"]) {
  switch (type) {
    case "BASKET_BROADCASTED":
    case "OFFER_SUBMITTED": return "Requests";
    case "PICKUP_UPDATE":
    case "RESERVATION_CREATED":
    case "RESERVATION_ACTIVATED":
    case "RESERVATION_CANCELLED":
    case "RESERVATION_COMPLETED":
    case "RESERVATION_EXPIRED": return "Pickups";
    default: return "System";
  }
}

export function MerchantNotificationCard({ notification, onPress }: { notification: AppNotification; onPress: () => void }) {
  const category = merchantNotificationCategory(notification.type);
  return <PressableScale onPress={onPress} scaleTo={0.98} style={styles.card}
    accessibilityLabel={`${notification.read ? "" : "Unread. "}${notification.title}. ${notification.message}. ${relativeTime(notification.createdAt)}`}>
    <View style={[styles.icon, category === "Pickups" && styles.pickupIcon]}>
      <TabIcon route={category === "System" ? "Updates" : category === "Pickups" ? "Orders" : "Requests"}
        focused={false} color={color.neutral.ink} />
    </View>
    <View style={styles.copy}>
      <Text variant="body" weight="bold">{notification.title}</Text>
      <Text variant="bodySm" color={color.neutral.inkMuted}>{notification.message}</Text>
      <Text variant="caption" color={color.neutral.inkMuted}>{relativeTime(notification.createdAt)}</Text>
    </View>
    <UnreadDot read={notification.read} />
  </PressableScale>;
}

export function MerchantCardSkeleton({ label, lines = 3 }: { label: string; lines?: number }) {
  return <View accessible accessibilityLabel={label} accessibilityState={{ busy: true }} style={styles.card}>
    <View style={styles.icon} />
    <View style={styles.copy}>
      {Array.from({ length: lines }, (_, index) => <View key={index} style={[styles.skeletonLine,
        { width: index % 2 ? "80%" : "52%" }]} />)}
    </View>
  </View>;
}

function UnreadDot({ read }: { read: boolean }) {
  const [opacity] = useState(() => new Animated.Value(read ? 0 : 1));
  const motion = useMotionEnabled();
  useEffect(() => {
    const value = read ? 0 : 1;
    if (!motion) { opacity.setValue(value); return; }
    const animation = Animated.timing(opacity, { toValue: value, duration: 180, useNativeDriver: motionTokens.native, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [motion, opacity, read]);
  return <Animated.View aria-hidden pointerEvents="none" style={[styles.unread, { opacity }]} />;
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md,
    borderWidth: 1, borderColor: color.neutral.border, borderRadius: radius.lg, backgroundColor: color.neutral.surface },
  copy: { flex: 1, minWidth: 0, gap: spacing.xxs },
  heading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs },
  icon: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: color.brand[100] },
  pickupIcon: { backgroundColor: color.status.attention.soft },
  skeletonLine: { height: 13, marginVertical: 2, borderRadius: radius.sm, backgroundColor: color.brand[100] },
  unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.status.positive.strong, alignSelf: "flex-start", marginTop: spacing.xs },
});
