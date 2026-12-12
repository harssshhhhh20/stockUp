import React from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { color } from "../theme/tokens";

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessible={false}>
      <Rect width={40} height={40} rx={10} fill={color.brand[500]} />
      <Path d="M9 17h22l-3 13H12L9 17Zm6 0 5-7 5 7M17 23h6" stroke={color.marigold[400]} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
