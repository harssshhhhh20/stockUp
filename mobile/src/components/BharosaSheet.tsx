import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BharosaResponse } from "../api/types";
import { color, font, frost, radius, spacing } from "../theme/tokens";
import { useMotionEnabled } from "../theme/motion";
import { Button } from "./Button";
import { Text } from "./Text";
import { ReputationBanner } from "./ReputationBanner";

type Props = {
  visible: boolean;
  onClose: () => void;
  data: BharosaResponse | null;
};

/**
 * "Why this score?" — the explanation, in sentences.
 *
 * No formula is ever shown. The reasons come from the server's explainer, and
 * deliberately include an unflattering line when one applies: a score that only
 * ever explains itself in praise reads as marketing, and shoppers stop
 * believing it.
 */
export function BharosaSheet({ visible, onClose, data }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const motion = useMotionEnabled();

  if (!data) return null;

  const bandCopy: Record<string, string> = {
    trusted: "Customers can count on this shop.",
    mixed: "Reasonably dependable, with room to improve.",
    risky: "Has let customers down more than once recently.",
    new: "Too new to judge fairly yet.",
  };

  return (
    <Modal visible={visible} transparent animationType={motion ? "slide" : "none"} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessible={false} focusable={false} />
      <View accessibilityViewIsModal style={[styles.sheet, {
        paddingBottom: Math.max(insets.bottom, spacing.sm),
        maxHeight: height - insets.top - spacing.md,
      }]}>
        <View style={styles.header}>
          <Text style={styles.score}>{data.score}</Text>
          <View style={styles.headerText}>
            <Text variant="h2" accessibilityRole="header">Bharosa</Text>
            {data.storeName ? (
              <Text variant="bodySm" color={color.neutral.inkMuted}>
                {data.storeName}
              </Text>
            ) : null}
          </View>
          <Button label="Close" variant="ghost" fullWidth={false} onPress={onClose} />
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <Text variant="body" color={color.neutral.inkMuted} style={styles.band}>
            {bandCopy[data.band] ?? ""}
          </Text>

          {data.tags?.length ? (
            <View style={styles.bannerWrap}>
              <ReputationBanner tags={data.tags} />
            </View>
          ) : null}

          <Text variant="caption" color={color.neutral.inkMuted} style={styles.whyLabel}>
            Why this score
          </Text>

          <View style={styles.reasons}>
            {data.reasons.map((r, i) => (
              <View key={i} style={styles.reasonRow}>
                <Text style={styles.reasonIcon}>{r.slice(0, 2).trim()}</Text>
                <Text variant="bodySm" color={color.neutral.ink} style={styles.reasonText}>
                  {r.slice(2).trim()}
                </Text>
              </View>
            ))}
          </View>

          <Text variant="bodySm" color={color.neutral.inkFaint} style={styles.footnote}>
            Based on how this shop has actually behaved
            {data.distinctCustomers > 0
              ? ` with ${data.distinctCustomers} shopper${data.distinctCustomers === 1 ? "" : "s"}`
              : ""}
            {" "}— not on star ratings alone.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: frost.scrim,
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    backgroundColor: color.neutral.surface,
    overflow: "hidden",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  scroll: { flexShrink: 1 },
  content: { gap: spacing.sm, paddingVertical: spacing.sm },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  score: {
    fontFamily: font.mono.bold,
    fontSize: 40,
    color: color.brand[600],
    lineHeight: 44,
  },
  headerText: { flex: 1, gap: 1 },
  band: { marginTop: -2 },
  bannerWrap: { marginTop: 2 },
  whyLabel: { marginTop: spacing.sm },
  reasons: { gap: spacing.xs },
  reasonRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  reasonIcon: { fontSize: 15, lineHeight: 22, width: 22 },
  reasonText: { flex: 1 },
  footnote: { marginTop: spacing.xs },
});
