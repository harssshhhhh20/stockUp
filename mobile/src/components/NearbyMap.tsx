import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapProps, MapPlaceholder, mapStyles, hasShopCoordinates, areaTint, deviceTint, rangeCircle, sameSpot } from "./NearbyMap.shared";

export function NearbyMap(props: MapProps) {
  if (!props.coords) return <MapPlaceholder />;
  return <WebMap {...props} />;
}

function WebMap({ coords, deviceCoords, center, stores, rangeMeters, onShopPress }: MapProps) {
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const latitude = (center ?? coords)?.latitude;
  const longitude = (center ?? coords)?.longitude;

  useEffect(() => {
    if (!node.current) return;
    const instance = L.map(node.current, { scrollWheelZoom: false, zoomControl: false });
    L.control.zoom({ position: "bottomleft" }).addTo(instance);
    map.current = instance;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(instance);
    markers.current = L.layerGroup().addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(node.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
      markers.current = null;
    };
  }, []);

  useEffect(() => {
    if (latitude == null || longitude == null) return;
    const bounds = L.latLng(latitude, longitude).toBounds(rangeMeters * 2.1);
    map.current?.fitBounds(bounds, { paddingTopLeft: [8, 58], paddingBottomRight: [8, 8], animate: false });
  }, [latitude, longitude, rangeMeters]);

  useEffect(() => {
    const group = markers.current;
    if (!group || !coords) return;
    group.clearLayers();
    L.circle([coords.latitude, coords.longitude], {
      radius: rangeMeters,
      color: rangeCircle.stroke,
      weight: rangeCircle.strokeWidth,
      fillOpacity: rangeCircle.fillOpacity,
      interactive: false,
    }).addTo(group);
    const dot = { color: "#fff", weight: 2, fillOpacity: 1, radius: 8 };
    if (!sameSpot(coords, deviceCoords)) {
      L.circleMarker([coords.latitude, coords.longitude], { ...dot, fillColor: areaTint }).bindTooltip("Shopping area").addTo(group);
    }
    stores.filter(hasShopCoordinates).forEach(store => {
      const label = document.createElement("span");
      label.textContent = store.name;
      const storefront = L.divIcon({
        className: "",
        html: `<span style="display:grid;place-items:center;width:27px;height:27px;border:2px solid white;border-radius:10px;background:${areaTint};color:white"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9l2-4h12l2 4v3H4zm2 3v7h12v-7m-8 7v-4h4v4"/></svg></span>`,
        iconSize: [27, 27], iconAnchor: [13, 13],
      });
      L.marker([store.latitude, store.longitude], { icon: storefront, title: store.name, alt: `View ${store.name}` })
        .bindTooltip(label).on("click", () => onShopPress(store)).addTo(group);
    });
    if (deviceCoords) {
      const shared = stores.some(store => hasShopCoordinates(store) && sameSpot(store, deviceCoords));
      L.circleMarker([deviceCoords.latitude, deviceCoords.longitude], shared
        ? { radius: 21, color: deviceTint, weight: 3, fillColor: "#fff", fillOpacity: 0.72 }
        : { ...dot, fillColor: deviceTint })
        .bindTooltip("Your current location").addTo(group);
    }
  }, [coords, stores, deviceCoords, rangeMeters, onShopPress]);

  return <View style={mapStyles.wrap}><div ref={node} aria-label="Map of nearby shops" style={{ height: "100%", width: "100%", zIndex: 0 }} /></View>;
}
