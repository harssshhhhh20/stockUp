import React from "react";
import { StyleSheet, View } from "react-native";
import { color, font, radius } from "../theme/tokens";
import { BharosaTag, BharosaTone } from "../api/types";
import { Text } from "./Text";
import { CustomerIcon } from "./CustomerUI";

type Props = {
  tags: BharosaTag[];
};

/**
 * The compact reputation strip that sits directly above a store name.
 *
 * Deliberately small: it is a caption, not a hero. Two tags at most, generated
 * server-side from the pillar values — never written by hand — and coloured
 * from the same five semantics used everywhere else in StockUp, so shoppers
 * learn the language once and read it everywhere.
 */
export function ReputationBanner({ tags }: Props) {
  if (!tags?.length) return null;

  return (
    <View style={styles.row} accessibilityRole="text">
      {tags.map((tag, i) => {
        const tone = toneColors(tag.tone);
        return (
            <View key={`${tag.label}-${i}`} style={[styles.tag, { backgroundColor: tone.soft }]}>
              <CustomerIcon name={tag.tone === "positive" ? "check" : "info"} tint={tone.strong} size={13} />
              <Text style={[styles.label, { color: tone.strong }]} numberOfLines={1}>
                {tag.label}
              </Text>
            </View>
        );
      })}
    </View>
  );
}

function toneColors(tone: BharosaTone) {
  switch (tone) {
    case "positive":
      return color.status.positive;
    case "attention":
      return color.status.attention;
    case "urgent":
      return color.status.urgent;
    case "special":
      return color.status.special;
    default:
      return color.status.info;
  }
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 4,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: radius.pill,
  },
  label: {
    fontFamily: font.body.bold,
    fontSize: 11.5,
    letterSpacing: 0.1,
  },
});
