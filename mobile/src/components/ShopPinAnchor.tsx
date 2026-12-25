import React, { useRef } from "react";
import { Pressable, View, type PressableProps } from "react-native";
import { measureShopPin, ShopPin, type ShopPinOrigin } from "./NearbyMap.shared";

type Props = Omit<PressableProps, "onPress" | "children"> & {
  children: React.ReactNode;
  onOpen: (origin: ShopPinOrigin) => void;
  paused?: boolean;
};

export function ShopPinAnchor({ children, onOpen, paused, ...props }: Props) {
  const pin = useRef<React.ComponentRef<typeof View>>(null);
  return (
    <Pressable {...props} onPress={() => onOpen(() => measureShopPin(pin.current))}>
      <View ref={pin} collapsable={false} accessible={false} accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <ShopPin paused={paused} />
      </View>
      {children}
    </Pressable>
  );
}
