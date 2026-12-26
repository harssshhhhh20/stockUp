import React from "react";
import { StyleSheet, View } from "react-native";
import type { NearbyStore } from "../api/types";
import { formatShopDistance } from "../lib/placeAddress";
import { color, radius, spacing } from "../theme/tokens";
import { BharosaBadge } from "./BharosaBadge";
import { TabIcon } from "./TabIcon";
import { CustomerIcon } from "./CustomerUI";
import { ShopPinAnchor } from "./ShopPinAnchor";
import type { ShopPinOrigin } from "./NearbyMap.shared";
import { ReputationBanner } from "./ReputationBanner";
import { Text } from "./Text";

export function NearbyShopRow({ shop, onOpen, onScore }: {
  shop: NearbyStore;
  onOpen: (origin: ShopPinOrigin) => void;
  onScore?: () => void;
}) {
  return <View style={[styles.row, onScore && styles.full]}>
    <ShopPinAnchor accessibilityRole="button" accessibilityLabel={`View ${shop.name}`}
      paused={shop.acceptingRequests === false} onOpen={onOpen} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <View style={styles.storeIcon}><TabIcon route="Shops" focused={false} color={color.neutral.ink} /></View>
      <View style={styles.copy}>
        <Text variant="h3">{shop.name}</Text>
        <Text variant="bodySm" color={color.neutral.inkMuted}>
          {formatShopDistance(shop.distanceKm)}{shop.acceptingRequests === false ? " · Requests paused" : " · Accepting requests"}
        </Text>
      </View>
      {onScore && <Text variant="bodySm" weight="bold" color={color.brand[600]}>Details</Text>}
      <CustomerIcon name="arrow" size={16} />
    </ShopPinAnchor>
    {onScore && <View style={styles.extra}>
      {!!shop.knownFor && <Text variant="bodySm">{shop.knownFor}</Text>}
      {!!shop.tags?.length && <ReputationBanner tags={shop.tags} />}
      <View style={styles.metrics}>
        <BharosaBadge score={shop.bharosa} band={shop.band} onPress={onScore} detailed />
        {shop.reviewCount > 0 && shop.averageStars != null && <Text variant="bodySm" color={color.neutral.inkMuted}>
          {shop.averageStars}/5 · {shop.reviewCount} {shop.reviewCount === 1 ? "review" : "reviews"}
        </Text>}
      </View>
    </View>}
  </View>;
}
const styles = StyleSheet.create({
  row: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.border },
  full: { borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: spacing.sm, backgroundColor: color.neutral.surface },
  storeIcon: { width: 38, height: 38, alignItems: "center", justifyContent: "center", backgroundColor: color.brand[100], borderRadius: radius.md },
  action: { minHeight: 62, paddingHorizontal: spacing.xxs, paddingVertical: spacing.xs, flexDirection: "row", alignItems: "center", gap: spacing.xs },
  pressed: { backgroundColor: color.brand[100] },
  copy: { flex: 1, minWidth: 0 },
  extra: { paddingHorizontal: spacing.xxs, paddingBottom: spacing.md, gap: spacing.xs },
  metrics: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.xs },
});
