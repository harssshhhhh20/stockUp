import React, { useEffect, useRef } from "react";
import {
  Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View,
} from "react-native";
import { Logo } from "../../components/Logo";
import { Screen } from "../../components/Screen";
import { Text } from "../../components/Text";
import { motionTokens, useMotionEnabled } from "../../theme/motion";
import { color, frost, font, spacing } from "../../theme/tokens";

type Props = {
  title: string;
  description: string;
  steps: readonly string[];
  current: number;
  onBack?: () => void;
  children: React.ReactNode;
};

export function SetupScreen({ title, description, steps, current, onBack, children }: Props) {
  const motion = useMotionEnabled();
  const slide = useRef(new Animated.Value(1)).current;
  const previous = useRef(current);

  useEffect(() => {
    const direction = Math.sign(current - previous.current);
    previous.current = current;
    if (!direction || !motion) {
      slide.setValue(1);
      return;
    }
    slide.setValue(0);
    const animation = Animated.timing(slide, {
      toValue: 1,
      duration: motionTokens.enter,
      easing: motionTokens.ease,
      useNativeDriver: motionTokens.native,
    });
    animation.start();
    return () => animation.stop();
  }, [current, motion, slide]);

  return (
    <Screen scroll={false} padded={false}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView key={current} keyboardShouldPersistTaps="handled">
          <View style={[styles.column, styles.brandBar]}>
            <View style={styles.brand}><Logo size={36} /><Text style={styles.wordmark} color={color.brand[700]}>StockUp</Text></View>
            {onBack && <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
              <Text variant="bodySm" weight="bold" color={color.brand[700]}>Back</Text>
            </Pressable>}
          </View>
          <View style={styles.masthead}>
            <View style={[styles.column, styles.heading]}>
              <Text variant="hero" accessibilityRole="header" color={color.neutral.ink}>{title}</Text>
              <Text color={color.neutral.inkMuted}>{description}</Text>
              <View style={styles.steps} accessible
                accessibilityLabel={`Step ${current + 1} of ${steps.length}, ${steps[current]}`}>
                {steps.map((label, index) => (
                  <View key={label} style={styles.step}>
                    <View style={[styles.line, index <= current && styles.filled]} />
                    <Text variant="bodySm" weight={index === current ? "bold" : "medium"}
                      color={index === current ? color.neutral.ink : color.neutral.inkMuted}>{label}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
          <Animated.View style={[styles.column, styles.body, {
            opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
            transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [3, 0] }) }],
          }]}>
            {children}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { alignSelf: "center", width: "100%", maxWidth: 480, paddingHorizontal: spacing.lg },
  brandBar: {
    minHeight: 54, flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", paddingVertical: spacing.xxs,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  wordmark: { fontFamily: font.display.extrabold, fontSize: 23, lineHeight: 30, letterSpacing: -0.7 },
  back: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs },
  masthead: { backgroundColor: color.brand[100], borderBottomWidth: 1, borderBottomColor: frost.edge },
  heading: { paddingVertical: spacing.lg, gap: spacing.xs },
  steps: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  step: { flex: 1, minWidth: 0, gap: spacing.xs },
  line: { height: 3, backgroundColor: color.neutral.borderStrong },
  filled: { backgroundColor: color.brand[500] },
  body: { paddingVertical: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
});
