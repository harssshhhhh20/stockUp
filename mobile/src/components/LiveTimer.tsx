import React from "react";
import { StyleSheet, Text } from "react-native";
import { useCountdown } from "../lib/useCountdown";
import { color, font } from "../theme/tokens";

export function LiveTimer({ expiresAt, label }: { expiresAt: string; label?: string }) {
  const remaining = useCountdown(expiresAt);
  if (remaining == null || !Number.isFinite(remaining)) return null;

  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const trailingSeconds = seconds % 60;
  const time = hours > 0 ? `${hours}h ${minutes}m` : minutes > 0 ? `${minutes}m ${trailingSeconds}s` : `${trailingSeconds}s`;
  const tint = remaining < 60000 ? color.status.urgent.strong
    : remaining < 300000 ? color.status.attention.strong : color.brand[700];

  return <Text style={[styles.timer, { color: tint }]}>
    {seconds === 0 ? "Expired" : label ? `${label} · ${time} left` : `${time} left`}
  </Text>;
}

const styles = StyleSheet.create({
  timer: { fontFamily: font.mono.medium, fontSize: 12, flexShrink: 1 },
});
