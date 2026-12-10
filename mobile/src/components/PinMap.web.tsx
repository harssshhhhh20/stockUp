import React, { useEffect, useRef } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Coords } from "../state/useLocation";

export function PinMap({ point, onPick }: { point: Coords | null; onPick: (p: Coords) => void }) {
  const node = useRef<HTMLDivElement>(null);
  const initial = useRef(point);
  const callback = useRef(onPick);
  callback.current = onPick;
  useEffect(() => {
    if (!node.current) return;
    const p = initial.current;
    const map = L.map(node.current).setView(p ? [p.latitude, p.longitude] : [22, 79], p ? 15 : 4);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    let pin: L.CircleMarker | undefined;
    function mark(pos: L.LatLngExpression) {
      if (pin) pin.setLatLng(pos);
      else pin = L.circleMarker(pos, { color: "#fff", fillColor: "#066457", fillOpacity: 1, weight: 3, radius: 9 }).addTo(map);
    }
    if (p) mark([p.latitude, p.longitude]);
    function pick(pos: L.LatLng) { mark(pos); callback.current({ latitude: pos.lat, longitude: pos.wrap().lng }); }
    map.on("click", e => pick(e.latlng));
    map.on("keypress", e => { if (e.originalEvent.key === "Enter") pick(map.getCenter()); });
    return () => { map.remove(); };
  }, []);
  return <div ref={node} aria-label="Pickup map. Click to drop a pin, or pan with arrow keys and press Enter." style={{height:235,width:"100%"}} />;
}
