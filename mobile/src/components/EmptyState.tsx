import React from "react";
import { StyleSheet, View } from "react-native";
import { color, radius, spacing } from "../theme/tokens";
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

export function ListSkeleton({ label }: { label: string }) {
  return <View accessible accessibilityLabel={label} accessibilityState={{ busy: true }} style={styles.loading}>
    {[0, 1, 2].map(row => <View key={row} style={styles.placeholder} />)}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: color.neutral.surface, borderRadius: radius.md, borderWidth: 1, borderColor: color.neutral.border, padding: spacing.md, gap: spacing.xxs },
  action: { marginTop: spacing.xs, alignSelf: "flex-start" },
  loading: { gap: spacing.xs },
  placeholder: { minHeight: 58, borderRadius: radius.sm, backgroundColor: color.neutral.surfaceMuted },
});
