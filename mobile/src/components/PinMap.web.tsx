import React, { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { PinProps } from "./PinMap";
import { FixedMapPin } from "./FixedMapPin";

export function PinMap({ start, onMove, onSettled }: PinProps) {
  const node = useRef<HTMLDivElement>(null);
  const initial = useRef(start);
  const callbacks = useRef({ onMove, onSettled });
  callbacks.current = { onMove, onSettled };
  useEffect(() => {
    if (!node.current) return;
    const point = initial.current;
    const map = L.map(node.current).setView(point ? [point.latitude, point.longitude] : [22, 79], point ? 15 : 4);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    map.on("movestart", () => callbacks.current.onMove());
    map.on("moveend", () => {
      const { lat, lng } = map.getCenter().wrap();
      callbacks.current.onSettled({ latitude: lat, longitude: lng });
    });
    return () => { map.remove(); };
  }, []);

  return <View style={styles.fill}>
    <div ref={node} aria-label="Pickup map. Pan to move the center pin. Use arrow keys when the map has focus."
      style={{ position: "absolute", inset: 0, zIndex: 0 }} />
    <FixedMapPin />
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
});
