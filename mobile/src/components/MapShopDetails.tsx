import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NearbyStore } from "../api/types";
import { formatShopDistance } from "../lib/placeAddress";
import { useMotionEnabled } from "../theme/motion";
import { color, frost, radius, spacing } from "../theme/tokens";
import { BharosaBadge } from "./BharosaBadge";
import { Button } from "./Button";
import { Text } from "./Text";

export function MapShopDetails({ shop, onClose, onBuildBasket }: {
  shop: NearbyStore;
  onClose: () => void;
  onBuildBasket: () => void;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const motion = useMotionEnabled();
  const paused = shop.acceptingRequests === false;

  return (
    <Modal visible transparent animationType={motion ? "slide" : "none"} onRequestClose={onClose}>
      <Pressable style={styles.scrim} accessible={false} focusable={false} onPress={onClose} />
      <View accessibilityViewIsModal style={[styles.sheet, {
        maxHeight: height - insets.top - spacing.md,
        paddingBottom: Math.max(insets.bottom, spacing.md),
      }]}>
        <View style={styles.header}>
          <Text variant="h2" accessibilityRole="header" style={styles.title}>{shop.name}</Text>
          <Button variant="ghost" fullWidth={false} label="Close" onPress={onClose} />
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.details}>
          <Text variant="bodySm" color={color.neutral.inkMuted}>
            {[shop.city, formatShopDistance(shop.distanceKm)].filter(Boolean).join(" · ")}
          </Text>
          <BharosaBadge score={shop.bharosa} band={shop.band} />
          {!!shop.knownFor && <Text variant="bodySm">{shop.knownFor}</Text>}
          {paused && <Text color={color.status.attention.strong}>This shop has paused requests.</Text>}
        </ScrollView>
        {!paused && <Button variant="basket" label="Build a basket for this shop" onPress={onBuildBasket} />}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: frost.scrim },
  sheet: {
    position: "absolute", bottom: 0, alignSelf: "center", width: "100%", maxWidth: 560,
    borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    backgroundColor: color.neutral.surface, paddingHorizontal: spacing.md, paddingTop: spacing.xs,
  },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  title: { flex: 1, minWidth: 0 },
  scroll: { flexShrink: 1 },
  details: { paddingBottom: spacing.md, gap: spacing.xs },
});
