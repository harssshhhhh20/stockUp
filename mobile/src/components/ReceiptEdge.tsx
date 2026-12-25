import React from "react";
import Svg, { Defs, Path, Pattern, Rect } from "react-native-svg";

export function ReceiptEdge({ fill, bottom = true, outline }: { fill: string; bottom?: boolean; outline?: string }) {
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  return <Svg width="100%" height={6} accessible={false} aria-hidden
    style={bottom ? { transform: [{ rotate: "180deg" }] } : undefined}>
    <Defs><Pattern id={id} width={12} height={6} patternUnits="userSpaceOnUse">
      <Path d="M0 6 6 0l6 6z" fill={fill} />
      {!!outline && <Path d="M0 6 6 0l6 6" stroke={outline} strokeWidth={0.8} fill="none" />}
    </Pattern></Defs>
    <Rect width="100%" height={6} fill={`url(#${id})`} />
  </Svg>;
}
