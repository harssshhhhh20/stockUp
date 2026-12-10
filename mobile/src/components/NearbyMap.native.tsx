import React, { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";
import { MapProps, MapPlaceholder, mapStyles, hasShopCoordinates, PlaceDot, rangeCircle, sameSpot, ShopPin } from "./NearbyMap.shared";

export function NearbyMap({ coords, deviceCoords, center, stores, rangeKm, onShopPress }: MapProps) {
  const map = useRef<MapView>(null);
  const latitude = (center ?? coords)?.latitude;
  const longitude = (center ?? coords)?.longitude;
  const delta = Math.max(.008, rangeKm * 2.5 / 111);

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
      >
        <Circle
          center={coords}
          radius={rangeKm * 1000}
          strokeColor={rangeCircle.stroke}
          strokeWidth={rangeCircle.strokeWidth}
          fillColor={rangeCircle.fill}
        />
        {!sameSpot(coords, deviceCoords) && <Marker coordinate={coords} title="Shopping area" anchor={{ x: .5, y: .5 }}>
          <PlaceDot current={false} />
        </Marker>}
        {stores.filter(hasShopCoordinates).map(store => (
          <Marker key={store.storeId} coordinate={store} title={store.name}
            description={store.acceptingRequests === false ? "Requests paused" : "Tap here to open shop"}
            onCalloutPress={() => onShopPress(store)} anchor={{ x: .5, y: .5 }}>
            <ShopPin paused={store.acceptingRequests === false} />
          </Marker>
        ))}
        {deviceCoords && <Marker coordinate={deviceCoords} title="Your current location" zIndex={2} anchor={{ x: .5, y: .5 }}>
          <PlaceDot current />
        </Marker>}
      </MapView>
    </View>
  );
}
