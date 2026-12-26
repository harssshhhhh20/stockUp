import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Button } from "../../components/Button";
import { CustomerIcon } from "../../components/CustomerUI";
import { SetupScreen } from "./SetupScreen";
import { useAuth } from "../../state/AuthContext";
import { useShoppingArea } from "../../state/ShoppingArea";
import { color, radius } from "../../theme/tokens";
import { motionTokens, useMotionEnabled } from "../../theme/motion";

export function PickupSetupScreen() {
  const { finishPickupSetup } = useAuth();
  const { coords, loading, open, openCurrent } = useShoppingArea();
  const motion = useMotionEnabled();
  const phase = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!loading && coords) finishPickupSetup();
  }, [coords, finishPickupSetup, loading]);

  useEffect(() => {
    if (!motion) return;
    const pulse = Animated.loop(Animated.timing(phase, {
      toValue: 1, duration: 1800, useNativeDriver: motionTokens.native, isInteraction: false,
    }));
    pulse.start();
    return () => { pulse.stop(); phase.setValue(0); };
  }, [motion, phase]);

  return <SetupScreen title="Find shops near you"
    description="Choose where you want to pick up your groceries." steps={["Profile", "Pickup area"]} current={1}>
    <View style={styles.map} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Svg width="100%" height="100%" viewBox="0 0 320 145" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
        <Path d="M0 30h88l72 42h160M0 112h90l70-40 83-72M54 0v145m212-145v145M125 0v145m80-145v145" fill="none"
          stroke={color.neutral.surface} strokeWidth={8} />
      </Svg>
      <Animated.View style={[styles.ring, {
        opacity: phase.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
        transform: [{ scale: phase.interpolate({ inputRange: [0, 1], outputRange: [0.65, 2] }) }],
      }]} />
      <View style={styles.marker}><CustomerIcon name="pin" tint={color.neutral.ink} size={26} /></View>
    </View>
    <Button label="Use my current location" variant="basket" disabled={loading} onPress={openCurrent} />
    <Button label="Choose manually" variant="secondary" disabled={loading} onPress={open} />
    <Button label="Set up later" variant="ghost" onPress={finishPickupSetup} />
  </SetupScreen>;
}

const styles = StyleSheet.create({
  map: { aspectRatio: 2.1, alignItems: "center", justifyContent: "center", overflow: "hidden",
    backgroundColor: color.brand[100], borderRadius: radius.lg },
  ring: { position: "absolute", width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: color.neutral.inkMuted },
  marker: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.brand[300], alignItems: "center", justifyContent: "center" },
});
