import React from "react";
import { StyleSheet, View } from "react-native";
import { color, spacing } from "../theme/tokens";
import { Text } from "./Text";

export function EmptyState({ title, body, action }: {
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.wrap}>
      <Text variant="h3" accessibilityRole="header">{title}</Text>
      {body && <Text variant="bodySm" color={color.neutral.inkMuted}>{body}</Text>}
      {action && <View style={styles.action}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.border, paddingVertical: spacing.lg, gap: spacing.xxs },
  action: { marginTop: spacing.xs, alignSelf: "flex-start" },
});
