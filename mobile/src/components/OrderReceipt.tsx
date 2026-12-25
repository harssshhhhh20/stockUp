import React, { useLayoutEffect, useRef, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { color, spacing } from "../theme/tokens";
import type { OrderDetail } from "../api/types";
import { Button } from "./Button";
import { Receipt } from "./Receipt";
import { Text } from "./Text";

export function OrderReceipt({ title, print = true, children }: React.PropsWithChildren<{
  title: string;
  print?: boolean;
}>) {
  const motion = useMotionEnabled();
  const [height, setHeight] = useState(0);
  const paper = useRef(new Animated.Value(0)).current;
  const [printing, setPrinting] = useState(false);
  const hasPrinted = useRef(false);

  useLayoutEffect(() => {
    if (!motion || !print || !height || hasPrinted.current) return;
    hasPrinted.current = true;
    paper.setValue(-height);
    setPrinting(true);
    const animation = Animated.timing(paper, {
      toValue: 0,
      duration: motionTokens.print,
      easing: motionTokens.ease,
      useNativeDriver: motionTokens.native,
      isInteraction: false,
    });
    animation.start(() => setPrinting(false));
    return () => {
      animation.stop();
      paper.setValue(0);
    };
  }, [height, motion, paper, print]);

  return (
    <View style={styles.clip} testID="order-receipt">
      <Animated.View
        onLayout={({ nativeEvent }) => {
          if (!hasPrinted.current) setHeight(nativeEvent.layout.height);
        }}
        style={motion && print ? { transform: [{ translateY: paper }] } : undefined}
      >
        <Receipt title={title}>{children}</Receipt>
      </Animated.View>
      {printing && motion && <View pointerEvents="none" style={styles.slot} testID="receipt-printing" />}
    </View>
  );
}

export function ReceiptField({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <Text variant="bodySm" color={color.neutral.inkMuted}>{label}</Text>
      <Text variant="bodySm" weight="semibold" style={styles.value}>{value}</Text>
    </View>
  );
}

export function ReceiptItems({ order }: { order: OrderDetail }) {
  const items = order.reservedItems ?? order.items;
  return (
    <>
      {(order.receiptLines?.length ?? items.length) > 0 && <View style={styles.items}>
        <Text variant="caption" color={color.neutral.inkMuted}>
          {order.reservedItems ? "Reserved items" : "Requested items"}
        </Text>
        {order.receiptLines ? order.receiptLines.map((line, index) => (
          <View key={index} style={styles.field}>
            <View style={styles.value}>
              <Text weight="semibold">{line.itemName}</Text>
              <Text variant="bodySm" color={color.neutral.inkMuted}>
                {line.quantity.toLocaleString("en-IN", { maximumFractionDigits: 6 })} {line.unit}
              </Text>
            </View>
            {line.quotedUnitPrice != null && <Text variant="mono">
              {money(line.quotedUnitPrice)} / {line.unit}
            </Text>}
          </View>
        )) : items.map((line, index) => <Text key={index}>{line}</Text>)}
      </View>}
      {order.quotedTotal != null && <ReceiptField label="Quoted total" value={money(order.quotedTotal)} />}
    </>
  );
}

function money(value: number) {
  return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function OrderReceiptActions({ onBack, onRate }: { onBack: () => void; onRate?: () => void }) {
  return (
    <View style={styles.actions}>
      <Button variant="ghost" label="Go back" onPress={onBack} style={styles.action} />
      <Button variant="ghost" label="Rate it" onPress={onRate ?? (() => {})} disabled={!onRate} style={styles.action} />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  slot: {
    position: "absolute",
    top: 0,
    left: spacing.xxs,
    right: spacing.xxs,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.neutral.borderStrong,
  },
  field: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.xxs },
  value: { flexShrink: 1 },
  items: { gap: spacing.xxs },
  actions: { flexDirection: "row", gap: spacing.xs },
  action: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: color.neutral.borderStrong },
});
