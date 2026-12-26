import React, { useEffect, useRef } from "react";
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { motionTokens, useMotionEnabled } from "../theme/motion";

export function FadeIn({ children, index = 0, from = 4, duration = motionTokens.enter, fromScale = 1, style }: React.PropsWithChildren<{
  index?: number;
  from?: number;
  duration?: number;
  fromScale?: number;
  style?: StyleProp<ViewStyle>;
}>) {
  const enabled = useMotionEnabled();
  const progress = useRef(new Animated.Value(1)).current;
  const started = useRef(false);

  useEffect(() => {
    if (!enabled) {
      progress.setValue(1);
      return;
    }
    if (started.current) return;
    started.current = true;
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      delay: Math.min(index, 3) * motionTokens.stagger,
      duration,
      easing: motionTokens.ease,
      useNativeDriver: motionTokens.native,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [duration, enabled, index, progress]);

  return (
    <Animated.View style={[style, enabled && {
      opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) },
        { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [fromScale, 1] }) }],
    }]}>
      {children}
    </Animated.View>
  );
}

export function PressableScale({ children, onPress, disabled, style, scaleTo = 0.99, accessibilityLabel, accessibilityHint }: {
  children: React.ReactNode;
  onPress?: PressableProps["onPress"];
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const enabled = useMotionEnabled();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!enabled || disabled) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [disabled, enabled, scale]);

  const move = (toValue: number) => {
    if (!enabled) return;
    Animated.spring(scale, { toValue, ...motionTokens.spring, useNativeDriver: motionTokens.native }).start();
  };

  return (
    <Pressable onPress={onPress} disabled={disabled} onPressIn={() => move(scaleTo)} onPressOut={() => move(1)}
      accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}>
      <Animated.View style={[style, enabled && { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}
