import React, { useEffect, useRef, useState } from "react";
import { Animated, PanResponder, Platform, StyleSheet, View, type ViewStyle } from "react-native";
import type { Reservation } from "../api/types";
import { selectionFeedback } from "../lib/interactionFeedback";
import { motionTokens } from "../theme/motion";

export function ReceiptPager({ rows, index, height, motion, onChange, children }: {
  rows: Reservation[];
  index: number;
  height: number;
  motion: boolean;
  onChange: (index: number) => void;
  children: (row: Reservation, active: boolean) => React.ReactNode;
}) {
  const offset = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);
  const [width, setWidth] = useState(0);
  const config = useRef({ index, width, motion, last: rows.length - 1, onChange });
  config.current = { index, width, motion, last: rows.length - 1, onChange };

  function settle(direction: number) {
    if (busy.current) return;
    const state = config.current;
    if (state.index + direction < 0 || state.index + direction > state.last) direction = 0;
    const commit = () => {
      if (direction) {
        selectionFeedback();
        state.onChange(state.index + direction);
      }
      busy.current = false;
    };
    if (!state.motion) { commit(); return; }
    busy.current = true;
    Animated.timing(offset, {
      toValue: -direction * state.width, duration: motionTokens.enter, easing: motionTokens.ease,
      useNativeDriver: motionTokens.native, isInteraction: false,
    }).start(({ finished }) => {
      if (finished) commit();
      else busy.current = false;
    });
  }

  const [gesture] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
      !busy.current && config.current.last > 0 && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5,
    onPanResponderMove: (_, { dx }) => {
      const { index, last, motion } = config.current;
      if (!motion) return;
      const boundary = (dx > 0 && index === 0) || (dx < 0 && index === last);
      offset.setValue(boundary ? dx * 0.17 : dx);
    },
    onPanResponderRelease: (_, { dx, vx }) => {
      const commit = Math.abs(dx) > Math.min(90, config.current.width * 0.24)
        || (Math.abs(dx) > 26 && Math.abs(vx) > 0.55);
      settle(commit ? -Math.sign(dx) : 0);
    },
    onPanResponderTerminate: () => settle(0),
  }));
  React.useLayoutEffect(() => { offset.setValue(0); }, [index, offset]);
  useEffect(() => () => offset.stopAnimation(), [offset]);

  return (
    <View {...gesture.panHandlers} testID="receipt-pager"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={[styles.clip, { height }, Platform.OS === "web" && webGesture]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: offset }] }]}>
        {rows.slice(Math.max(0, index - 1), index + 2).map((row, slot) => {
          const relative = Math.max(0, index - 1) + slot - index;
          const active = relative === 0;
          return <View key={row.id} pointerEvents={active ? "auto" : "none"}
            accessibilityElementsHidden={!active} importantForAccessibility={active ? "auto" : "no-hide-descendants"}
            aria-hidden={!active} style={[StyleSheet.absoluteFill, { left: width * relative, right: -width * relative }]}
          >
            {children(row, active)}
          </View>;
        })}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ clip: { width: "100%", overflow: "hidden" } });
const webGesture = { touchAction: "pan-y" } as ViewStyle;
