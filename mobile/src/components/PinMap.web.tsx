import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import type { PinProps } from "./PinMap";
import { FixedMapPin } from "./FixedMapPin";

export function PinMap({ target, moving, preview, onMove, onSettled, onReady }: PinProps) {
  const motion = useMotionEnabled();
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const initial = useRef(target);
  const lastTarget = useRef(target);
  const retargeting = useRef(false);
  const callbacks = useRef({ onMove, onSettled, onReady });
  callbacks.current = { onMove, onSettled, onReady };
  useEffect(() => {
    if (!node.current) return;
    const point = initial.current;
    const instance = L.map(node.current, { scrollWheelZoom: false, zoomControl: false })
      .setView(point ? [point.latitude, point.longitude] : [22, 79], point ? 16 : 4);
    map.current = instance;
    if (preview && point) L.circleMarker([point.latitude, point.longitude], { radius: 8, weight: 3, color: "#FFFFFF",
      fillColor: "#261C15", fillOpacity: 1 }).addTo(instance).bindTooltip("Registered shop location");
    L.control.zoom({ position: "topleft" }).addTo(instance);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(instance);

    instance.on("movestart", () => callbacks.current.onMove());
    instance.on("moveend", () => {
      if (retargeting.current) return;
      const { lat, lng } = instance.getCenter().wrap();
      callbacks.current.onSettled({ latitude: lat, longitude: lng });
    });
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(node.current);
    callbacks.current.onReady();
    return () => { observer.disconnect(); instance.remove(); map.current = null; };
  }, [preview]);

  useEffect(() => {
    if (!target || lastTarget.current === target || !map.current) return;
    lastTarget.current = target;
    const center: L.LatLngTuple = [target.latitude, target.longitude];
    retargeting.current = true;
    map.current.stop();
    retargeting.current = false;
    if (motion) map.current.flyTo(center, Math.max(16, map.current.getZoom()), { duration: motionTokens.camera / 1000 });
    else map.current.setView(center, Math.max(16, map.current.getZoom()), { animate: false });
  }, [motion, target]);

  return <View style={styles.fill}>
    <div ref={node} aria-label={preview ? "Registered shop location. Use arrow keys to pan." : "Pickup map. Pan to move the center pin. Use arrow keys when the map has focus."}
      style={{ position: "absolute", inset: 0, zIndex: 0 }} />
    {!preview && <FixedMapPin moving={moving} />}
  </View>;
}

const styles = StyleSheet.create({ fill: { flex: 1, minHeight: 0 } });
