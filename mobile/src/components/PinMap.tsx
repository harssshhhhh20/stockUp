import React, { useRef } from "react";
import { StyleSheet, View } from "react-native";
import MapView from "react-native-maps";
import type { Coords } from "../state/useLocation";
import { samePoint } from "../lib/placeAddress";
import { FixedMapPin } from "./FixedMapPin";

export type PinProps = {
  start: Coords | null;
  onMove: () => void;
  onSettled: (point: Coords) => void;
};

const overview: Coords = { latitude: 22, longitude: 79 };

export function PinMap({ start, onMove, onSettled }: PinProps) {
  const center = useRef(start ?? overview);
  const delta = start ? 0.015 : 24;
  return <View style={styles.fill}>
    <MapView style={StyleSheet.absoluteFill}
      initialRegion={{ ...center.current, latitudeDelta: delta, longitudeDelta: delta }}
      accessibilityLabel="Pickup map. Move the map to position the center pin."
      rotateEnabled={false}
      pitchEnabled={false}
      toolbarEnabled={false}
      onRegionChange={region => {
        if (!samePoint(center.current, region)) onMove();
      }}
      onRegionChangeComplete={({ latitude, longitude }) => {
        const point = { latitude, longitude };
        onSettled(point);
      }}
    />
    <FixedMapPin />
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
});
