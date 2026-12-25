import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, radius, spacing } from "../theme/tokens";
import { Text } from "./Text";

export function Receipt({ title, children, style }: React.PropsWithChildren<{
  title: string;
  style?: StyleProp<ViewStyle>;
}>) {
  return (
    <View style={[styles.paper, style]}>
      <Text variant="h3" accessibilityRole="header" style={styles.title}>{title}</Text>
      <View style={styles.perforation} />
      <View style={styles.body}>{children}</View>
      <View style={styles.perforation} />
    </View>
  );
}

const styles = StyleSheet.create({
  paper: {
    backgroundColor: color.neutral.surface,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  title: { color: color.brand[700] },
  body: { gap: spacing.sm },
  perforation: {
    borderTopWidth: 1,
    borderColor: color.neutral.borderStrong,
    borderStyle: "dashed",
  },
});
