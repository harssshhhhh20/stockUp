import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import type { Coords } from "../state/useLocation";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { FixedMapPin } from "./FixedMapPin";

export type PinProps = {
  target: Coords | null;
  moving: boolean;
  preview?: boolean;
  onMove: () => void;
  onSettled: (point: Coords) => void;
  onReady: () => void;
};

const overview: Coords = { latitude: 22, longitude: 79 };

export function PinMap({ target, moving, preview, onMove, onSettled, onReady }: PinProps) {
  const motion = useMotionEnabled();
  const map = useRef<MapView>(null);
  const initial = useRef(target);
  const lastTarget = useRef(target);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready || !target || lastTarget.current === target) return;
    lastTarget.current = target;
    const region = { ...target, latitudeDelta: 0.015, longitudeDelta: 0.015 };
    if (motion) map.current?.animateToRegion(region, motionTokens.camera);
    else {
      map.current?.animateToRegion(region, 0);
      onSettled(target);
    }
  }, [motion, onSettled, ready, target]);

  const delta = initial.current ? 0.015 : 24;
  return <View style={styles.fill}>
    <MapView ref={map} style={StyleSheet.absoluteFill}
      initialRegion={{ ...(initial.current ?? overview), latitudeDelta: delta, longitudeDelta: delta }}
      accessibilityLabel={preview ? "Registered shop location" : "Pickup map. Move the map to position the center pin."}
      rotateEnabled={false}
      pitchEnabled={false}
      toolbarEnabled={false}
      onMapReady={() => { setReady(true); onReady(); }}
      onRegionChange={onMove}
      onRegionChangeComplete={({ latitude, longitude }) => onSettled({ latitude, longitude })}
    >
      {preview && target && <Marker coordinate={target} title="Registered shop location" />}
    </MapView>
    {!preview && <FixedMapPin moving={moving} />}
  </View>;
}

const styles = StyleSheet.create({ fill: { flex: 1, minHeight: 0 } });
