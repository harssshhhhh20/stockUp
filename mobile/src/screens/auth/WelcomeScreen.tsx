import React, { useEffect, useRef } from "react";
import { Animated, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import Svg, { G, Path, Rect } from "react-native-svg";
import { Screen } from "../../components/Screen";
import { useBrandLaunch } from "../../components/LaunchAnimation";
import { BrandLogo } from "../../components/BrandLogo";
import { Button } from "../../components/Button";
import { Text } from "../../components/Text";
import { color, radius, spacing } from "../../theme/tokens";
import { motionTokens, useMotionEnabled } from "../../theme/motion";

export function WelcomeScreen({ onPresented }: { onPresented: () => void }) {
  const nav = useNavigation<any>();
  const { active: launching } = useBrandLaunch();
  useEffect(() => { if (!launching) onPresented(); }, [launching, onPresented]);
  const enabled = useMotionEnabled();
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (launching) { progress.setValue(0); return; }
    if (!enabled) { progress.setValue(1); return; }
    progress.setValue(0);
    const entrance = Animated.timing(progress, {
      toValue: 1, duration: 1000, useNativeDriver: motionTokens.native,
      easing: motionTokens.ease, isInteraction: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [enabled, launching, progress]);

  const reveal = (start: number, end: number, rise: number) => ({
    opacity: progress.interpolate({ inputRange: [start, end], outputRange: [0, 1], extrapolate: "clamp" }),
    transform: [{ translateY: progress.interpolate({ inputRange: [start, end], outputRange: [rise, 0], extrapolate: "clamp" }) }],
  });

  return <Screen padded={false} scroll={false}>
    <ScrollView contentContainerStyle={styles.column} bounces={false}>
      <BrandLogo launchTarget size={40} variant="lockup" />
      <View style={styles.body}>
      <View style={styles.scene} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <Animated.View style={[StyleSheet.absoluteFill, reveal(0.2, 0.45, 7)]}>
          <Svg width="100%" height="100%" viewBox="0 0 320 180">
            <Path d="M20 147h280M30 146V68l31-20 31 20v78m136 0V59l30-18 31 18v87" fill="none" stroke={color.neutral.inkMuted} strokeWidth={2} />
            <Path d="M47 81h12v16H47zm23 0h12v16H70zm177-7h12v16h-12zm22 0h12v16h-12z" fill={color.neutral.surface} />
            <Rect x="41" y="111" width="43" height="35" rx="3" fill={color.neutral.surface} />
            <Rect x="240" y="109" width="42" height="37" rx="3" fill={color.neutral.surface} />
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, reveal(0.45, 0.65, 6)]}>
          <Svg width="100%" height="100%" viewBox="0 0 320 180">
            <G stroke={color.neutral.ink} strokeWidth={2.5} strokeLinejoin="round">
              <Rect x="96" y="47" width="128" height="100" rx="6" fill={color.neutral.background} />
              <Path d="M90 68h140l9 25c0 8-14 11-22 4-7 7-21 7-28 0-7 7-21 7-28 0-7 7-21 7-28 0-7 7-21 7-28 0-8 7-22 4-22-4Z" fill={color.brand[300]} />
              <Rect x="111" y="110" width="48" height="23" rx="3" fill={color.brand[100]} />
              <Path d="M173 147v-36h33v36" fill={color.brand[100]} />
            </G>
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, reveal(0.65, 0.85, 10)]}>
          <Svg width="100%" height="100%" viewBox="0 0 320 180">
            <Path d="M224 128h35l4 31h-43zm8 0v-5a9 9 0 0 1 18 0v5" fill={color.brand[300]} stroke={color.neutral.ink} strokeWidth={2.5} strokeLinejoin="round" />
            <Path d="m233 143 5 5 9-10" stroke={color.neutral.ink} strokeWidth={2} fill="none" />
          </Svg>
        </Animated.View>
      </View>
      <Animated.View style={[styles.copy, reveal(0.78, 1, 8)]}>
        <Text variant="hero" accessibilityRole="header">Shop local.{"\n"}Pick up with confidence.</Text>
        <Text color={color.neutral.inkMuted}>Ask nearby shops what they have, reserve your groceries, and collect them when you’re ready.</Text>
        <View style={styles.actions}>
          <Button label="Get started" variant="basket" onPress={() => nav.navigate("WelcomeRole")} />
          <Button label="Already have an account? Sign in" variant="ghost" onPress={() => nav.navigate("SignIn")} />
        </View>
      </Animated.View>
      </View>
    </ScrollView>
  </Screen>;
}

const styles = StyleSheet.create({
  column: { flexGrow: 1, width: "100%", maxWidth: 500, alignSelf: "center", gap: spacing.lg, padding: spacing.lg },
  body: { flexGrow: 1, justifyContent: "center", gap: spacing.lg },
  scene: { width: "100%", aspectRatio: 1.8, backgroundColor: color.brand[100], borderRadius: radius.lg },
  copy: { gap: spacing.sm },
  actions: { gap: spacing.xxs, marginTop: spacing.sm },
});
