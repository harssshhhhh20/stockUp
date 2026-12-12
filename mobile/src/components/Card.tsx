import React from "react";
import { Pressable, StyleSheet, View, ViewStyle } from "react-native";
import { color, radius, spacing } from "../theme/tokens";

type Props = {
  children: React.ReactNode;
  onPress?: () => void;
  selected?: boolean;
  style?: ViewStyle;
};

export function Card({ children, onPress, selected, style }: Props) {
  const content = (
    <View
      style={[
        styles.card,
        onPress && styles.row,
        style,
      ]}
    >
      {children}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={selected == null ? undefined : { selected }}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.neutral.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.neutral.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  row: { minHeight: 48, borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, paddingHorizontal: spacing.sm },
  pressed: {
    opacity: 0.92,
  },
});
