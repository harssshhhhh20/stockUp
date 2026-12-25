import React from "react";
import { StyleSheet, View, Pressable } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, frost, radius, spacing } from "../theme/tokens";
import { contentWidth } from "../theme/layoutStyles";
import { useOpaqueMaterials } from "../theme/materials";
import { Text } from "./Text";

type Props = {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onBack?: () => void;
  plain?: boolean;
};

export function AppBar({ title, subtitle, right, onBack, plain = false }: Props) {
  const insets = useSafeAreaInsets();
  const opaque = useOpaqueMaterials();

  return (
    <View style={[styles.wrap, plain && styles.plain, { paddingTop: insets.top + spacing.xs,
      backgroundColor: plain ? color.neutral.background : opaque ? color.neutral.surface : frost.chrome }]}>
      <View style={[styles.row, contentWidth.column]}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}>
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
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: color.neutral.border,
  },
  plain: { borderBottomWidth: 0, paddingHorizontal: spacing.lg },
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
    borderRadius: radius.pill,
  },
  backPressed: { backgroundColor: color.brand[100] },
  titleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
