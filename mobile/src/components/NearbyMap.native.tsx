import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMotionEnabled, motionTokens } from "../theme/motion";
import MapView, { Circle, Marker } from "react-native-maps";
import { MapProps, MapPlaceholder, mapStyles, hasShopCoordinates, PlaceDot, rangeCircle, sameSpot, ShopPin, usePickupRadiusMotion } from "./NearbyMap.shared";
import { FadeIn } from "./Motion";

export function NearbyMap({ coords, deviceCoords, center, stores, rangeMeters, onShopPress, selectedStoreId, height }: MapProps) {
  const motion = useMotionEnabled();
  const map = useRef<MapView>(null);
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const latitude = (center ?? coords)?.latitude;
  const longitude = (center ?? coords)?.longitude;
  const delta = Math.max(.001, rangeMeters * 2.5 / 111_000);

  useEffect(() => {
    if (latitude == null || longitude == null) return;
    map.current?.animateToRegion({
      latitude, longitude, latitudeDelta: delta,
      longitudeDelta: delta / Math.max(.2, Math.cos(latitude * Math.PI / 180)),
    }, motion ? motionTokens.camera : 0);
  }, [latitude, longitude, delta, motion]);

  if (!coords) return <MapPlaceholder height={height} />;
  return (
    <View ref={frame} collapsable={false} style={[mapStyles.wrap, height == null ? null : { height }]}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: coords.latitude, longitude: coords.longitude, latitudeDelta: delta, longitudeDelta: delta }}
        toolbarEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        mapPadding={{ top: 12, right: 0, bottom: 0, left: 0 }}
      >
        <PickupCircle center={coords} meters={rangeMeters} motion={motion} />
        {!sameSpot(coords, deviceCoords) && <Marker coordinate={coords} title="Shopping area" anchor={{ x: .5, y: .5 }}>
          <PlaceDot current={false} />
        </Marker>}
        {stores.filter(hasShopCoordinates).map((store, index) => (
          <Marker key={store.storeId} coordinate={store} accessibilityLabel={`View ${store.name}`} zIndex={3}
            stopPropagation onPress={({ nativeEvent }) => {
              const position = nativeEvent.position;
              onShopPress(store, async () => {
                const instance = map.current;
                if (!instance) return null;
                const [point, bounds] = await Promise.all([
                  position ?? instance.pointForCoordinate(store),
                  new Promise<{ x: number; y: number } | null>(resolve => {
                    if (!frame.current) resolve(null);
                    else frame.current.measureInWindow((x, y, width, height) => {
                      resolve(width > 0 && height > 0 ? { x, y } : null);
                    });
                  }),
                ]);
                if (!bounds) return null;
                return { x: bounds.x + point.x, y: bounds.y + point.y };
              });
            }} anchor={{ x: .5, y: .5 }}>
            <FadeIn index={index} from={2}><ShopPin selected={store.storeId === selectedStoreId}
              paused={store.acceptingRequests === false} /></FadeIn>
          </Marker>
        ))}
        {deviceCoords && <Marker coordinate={deviceCoords} title="Your current location" zIndex={2} anchor={{ x: .5, y: .5 }}>
          <PlaceDot current sharedWithShop={stores.some(store => hasShopCoordinates(store) && sameSpot(store, deviceCoords))} />
        </Marker>}
      </MapView>
    </View>
  );
}

function PickupCircle({ center, meters, motion }: { center: NonNullable<MapProps["coords"]>; meters: number; motion: boolean }) {
  const [visibleRadius, setVisibleRadius] = useState(meters);
  usePickupRadiusMotion(meters, motion, setVisibleRadius);
  return <Circle center={center} radius={visibleRadius} strokeColor={rangeCircle.stroke}
    strokeWidth={rangeCircle.strokeWidth} fillColor={rangeCircle.fill} />;
}
