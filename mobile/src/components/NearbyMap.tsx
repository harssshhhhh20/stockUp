import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapProps, MapPlaceholder, mapStyles, hasShopCoordinates, areaTint, deviceTint, rangeCircle, sameSpot, shopPinPath, shopPinShape, shopPinSize, usePickupRadiusMotion } from "./NearbyMap.shared";
import { color } from "../theme/tokens";

export function NearbyMap(props: MapProps) {
  if (!props.coords) return <MapPlaceholder height={props.height} />;
  return <WebMap {...props} />;
}

function WebMap({ coords, deviceCoords, center, stores, rangeMeters, onShopPress, selectedStoreId, height }: MapProps) {
  const motion = useMotionEnabled();
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const shopMarkers = useRef(new Map<string, L.Marker>());
  const circle = useRef<L.Circle | null>(null);
  const currentRadius = useRef(rangeMeters);
  const latitude = (center ?? coords)?.latitude;
  const longitude = (center ?? coords)?.longitude;

  useEffect(() => {
    if (!node.current) return;
    const instance = L.map(node.current, { scrollWheelZoom: false, zoomControl: false, zoomAnimation: false });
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
    map.current?.fitBounds(bounds, { paddingTopLeft: [8, 12], paddingBottomRight: [8, 8], animate: motion, duration: motionTokens.camera / 1000 });
  }, [latitude, longitude, rangeMeters, motion]);

  const areaLat = coords?.latitude;
  const areaLng = coords?.longitude;
  useEffect(() => {
    if (!map.current || areaLat == null || areaLng == null) return;
    const pickup = L.circle([areaLat, areaLng], { radius: currentRadius.current, color: rangeCircle.stroke,
      weight: rangeCircle.strokeWidth, fillColor: rangeCircle.fillColor, fillOpacity: rangeCircle.fillOpacity, interactive: false }).addTo(map.current);
    circle.current = pickup;
    return () => { pickup.remove(); circle.current = null; };
  }, [areaLat, areaLng]);
  usePickupRadiusMotion(rangeMeters, motion, (radius) => {
    currentRadius.current = radius;
    circle.current?.setRadius(radius);
  });

  useEffect(() => {
    const group = markers.current;
    if (!group || !coords) return;
    const previous = new Set(shopMarkers.current.keys());
    group.clearLayers();
    shopMarkers.current.clear();
    const dot = { color: "#fff", weight: 2, fillOpacity: 1, radius: 8 };
    if (!sameSpot(coords, deviceCoords)) {
      L.circleMarker([coords.latitude, coords.longitude], { ...dot, fillColor: areaTint }).bindTooltip("Shopping area").addTo(group);
    }
    stores.filter(hasShopCoordinates).forEach((store, index) => {
      const label = document.createElement("span");
      label.textContent = store.name;
      const storefront = L.divIcon({
        className: "",
        html: `<span style="display:block;width:${shopPinSize}px;height:${shopPinSize}px"><svg width="${shopPinSize}" height="${shopPinSize}" viewBox="0 0 34 34"><path data-pin-fill d="${shopPinShape}" fill="${areaTint}" stroke="white" stroke-width="1.2"/><path d="${shopPinPath}" transform="translate(7.7 5) scale(.78)" fill="none" stroke="white" stroke-width="1.65" stroke-linejoin="round"/></svg></span>`,
        iconSize: [shopPinSize, shopPinSize], iconAnchor: [shopPinSize / 2, shopPinSize / 2],
      });
      const marker = L.marker([store.latitude, store.longitude], { icon: storefront, title: store.name, alt: `View ${store.name}` })
        .bindTooltip(label).on("click", () => {
          const origin = marker.getElement()?.getBoundingClientRect();
          onShopPress(store, origin ? async () => ({
            x: origin.left + origin.width / 2,
            y: origin.top + origin.height / 2,
          }) : undefined);
        }).addTo(group);
      shopMarkers.current.set(store.storeId, marker);
      if (motion && !previous.has(store.storeId)) {
        marker.getElement()?.querySelector("span")?.animate?.([
          { opacity: 0.3, transform: "scale(0.9)" }, { opacity: 1, transform: "scale(1)" },
        ], { duration: motionTokens.enter, delay: Math.min(index, 4) * motionTokens.stagger, fill: "backwards" });
      }
    });
    if (deviceCoords) {
      const shared = stores.some(store => hasShopCoordinates(store) && sameSpot(store, deviceCoords));
      L.circleMarker([deviceCoords.latitude, deviceCoords.longitude], shared
        ? { radius: 21, color: deviceTint, weight: 3, fillColor: "#fff", fillOpacity: 0.72 }
        : { ...dot, fillColor: deviceTint })
        .bindTooltip("Your current location").addTo(group);
    }
  }, [coords, stores, deviceCoords, onShopPress, motion]);

  useEffect(() => {
    for (const [storeId, marker] of shopMarkers.current) {
      const selected = storeId === selectedStoreId;
      const pin = marker.getElement()?.querySelector("[data-pin-fill]");
      const paused = stores.find(shop => shop.storeId === storeId)?.acceptingRequests === false;
      pin?.setAttribute("fill", selected ? deviceTint : paused ? color.neutral.inkMuted : areaTint);
      marker.setZIndexOffset(selected ? 500 : 0);
    }
  }, [selectedStoreId, coords, stores, deviceCoords, onShopPress, motion]);

  return <View style={[mapStyles.wrap, height == null ? null : { height }]}><div ref={node} aria-label="Map of nearby shops" style={{ height: "100%", width: "100%", zIndex: 0 }} /></View>;
}
