import React from "react";
import { Image } from "react-native";

const mark = require("../../assets/brand-mark.png");
const lockup = require("../../assets/brand-lockup.png");
const word = require("../../assets/brand-wordmark.png");

export function Logo({ size = 40, variant = "mark" }: {
  size?: number;
  variant?: "mark" | "lockup" | "word";
}) {
  const width = size * (variant === "lockup" ? 300 / 79 : variant === "word" ? 202 / 58 : 87 / 79);
  return <Image
    source={variant === "lockup" ? lockup : variant === "word" ? word : mark}
    resizeMode="contain" style={{ width, height: size }}
    accessible={variant !== "mark"} accessibilityLabel={variant === "mark" ? undefined : "StockUp"}
  />;
}
