import React, { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";
import { MapProps, MapPlaceholder, mapStyles, hasShopCoordinates, PlaceDot, rangeCircle, sameSpot, ShopPin } from "./NearbyMap.shared";

export function NearbyMap({ coords, deviceCoords, center, stores, rangeMeters, onShopPress }: MapProps) {
  const map = useRef<MapView>(null);
  const latitude = (center ?? coords)?.latitude;
  const longitude = (center ?? coords)?.longitude;
  const delta = Math.max(.001, rangeMeters * 2.5 / 111_000);

  useEffect(() => {
    if (latitude == null || longitude == null) return;
    map.current?.animateToRegion({
      latitude, longitude, latitudeDelta: delta,
      longitudeDelta: delta / Math.max(.2, Math.cos(latitude * Math.PI / 180)),
    }, 250);
  }, [latitude, longitude, delta]);

  if (!coords) return <MapPlaceholder />;
  return (
    <View style={mapStyles.wrap}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: coords.latitude, longitude: coords.longitude, latitudeDelta: delta, longitudeDelta: delta }}
        toolbarEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        mapPadding={{ top: 56, right: 0, bottom: 0, left: 0 }}
      >
        <Circle
          center={coords}
          radius={rangeMeters}
          strokeColor={rangeCircle.stroke}
          strokeWidth={rangeCircle.strokeWidth}
          fillColor={rangeCircle.fill}
        />
        {!sameSpot(coords, deviceCoords) && <Marker coordinate={coords} title="Shopping area" anchor={{ x: .5, y: .5 }}>
          <PlaceDot current={false} />
        </Marker>}
        {stores.filter(hasShopCoordinates).map(store => (
          <Marker key={store.storeId} coordinate={store} accessibilityLabel={`View ${store.name}`} zIndex={3}
            stopPropagation onPress={() => onShopPress(store)} anchor={{ x: .5, y: .5 }}>
            <ShopPin paused={store.acceptingRequests === false} />
          </Marker>
        ))}
        {deviceCoords && <Marker coordinate={deviceCoords} title="Your current location" zIndex={2} anchor={{ x: .5, y: .5 }}>
          <PlaceDot current sharedWithShop={stores.some(store => hasShopCoordinates(store) && sameSpot(store, deviceCoords))} />
        </Marker>}
      </MapView>
    </View>
  );
}
