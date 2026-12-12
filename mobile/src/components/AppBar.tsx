import React from "react";
import { StyleSheet, View, Pressable } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, spacing } from "../theme/tokens";
import { contentWidth } from "../theme/layoutStyles";
import { Text } from "./Text";

type Props = {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onBack?: () => void;
};

export function AppBar({ title, subtitle, right, onBack }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + spacing.xs }]}>
      <View style={[styles.row, contentWidth.column]}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            style={styles.back}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path
                d="M15 5 8 12l7 7"
                stroke={color.brand[600]}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </Svg>
          </Pressable>
        ) : null}
        <View style={styles.titleWrap}>
          <Text variant="h1" accessibilityRole="header" weight="bold">{title}</Text>
          {subtitle ? (
            <Text variant="bodySm" color={color.neutral.inkMuted}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View>{right}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexShrink: 0,
    backgroundColor: color.neutral.surface,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: color.neutral.border,
  },
  row: {
    flexDirection: "row",
    minHeight: 48,
    alignItems: "center",
    gap: spacing.xs,
  },
  back: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -spacing.xs,
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
