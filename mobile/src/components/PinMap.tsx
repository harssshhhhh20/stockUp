import React from "react";
import MapView, { Marker } from "react-native-maps";
import type { Coords } from "../state/useLocation";

export type PinProps = { point: Coords | null; onPick: (point: Coords) => void };
export function PinMap({ point, onPick }: PinProps) {
  return <MapView style={{ height: 235, width: "100%" }}
    initialRegion={{ latitude: point?.latitude ?? 22, longitude: point?.longitude ?? 79,
      latitudeDelta: point ? 0.025 : 32, longitudeDelta: point ? 0.025 : 32 }}
    onPress={e => onPick(e.nativeEvent.coordinate)}>
    {point && <Marker coordinate={point} draggable onDragEnd={e => onPick(e.nativeEvent.coordinate)} />}
  </MapView>;
}
