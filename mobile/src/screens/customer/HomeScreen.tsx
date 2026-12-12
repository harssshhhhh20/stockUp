import React, { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Svg, { Path } from "react-native-svg";
import { NearbyMap } from "../../components/NearbyMap";
import { BharosaBadge } from "../../components/BharosaBadge";
import { ReputationBanner } from "../../components/ReputationBanner";
import { BharosaSheet } from "../../components/BharosaSheet";
import { ShoppingAreaHeader } from "../../components/ShoppingAreaHeader";
import { useToast } from "../../components/Toast";
import { BasketApi, BharosaApi, DiscoveryApi, ReservationApi } from "../../api/endpoints";
import type { BharosaResponse, NearbyStore } from "../../api/types";
import { devicePositionIfAllowed, type Coords } from "../../state/useLocation";
import { useShoppingArea } from "../../state/ShoppingArea";
import { homeColor as color, homeFont as font } from "../../theme/customerHome";

const groceryPhoto = require("../../../assets/customer-home/groceries.jpg");
const basketPhoto = require("../../../assets/customer-home/basket.jpg");
const ranges = [1, 3, 5, 10];
const paths = {
  arrow: "M4 12h15m-6-6 6 6-6 6",
  diagonal: "M6 18 18 6M8 6h10v10",
  chevron: "m6 9 6 6 6-6",
  map: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15",
  store: "M4 10v11h16V10m-17 0 2-6h14l2 6H3Zm6 11v-6h6v6",
} as const;

function Icon({ name }: { name: keyof typeof paths }) {
  return <Svg accessible={false} width={18} height={18} viewBox="0 0 24 24">
    <Path d={paths[name]} fill="none" stroke={color.forest} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

type CurrentAction = { screen: "ReservationDetail" | "BasketDetail"; params: Record<string, string>; label: string };
type Discovery = { key: string; stores: NearbyStore[] | null; failed: boolean };

export function HomeScreen() {
  const nav = useNavigation<any>();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const wide = width >= 840;
  const compact = width < 370;
  const { coords, deviceCoords, requestDevice, open, loading: loadingArea } = useShoppingArea();
  const [rangeKm, setRangeKm] = useState(3);
  const [choosingRange, setChoosingRange] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [knownDevice, setKnownDevice] = useState<Coords | null>(null);
  const [showDevice, setShowDevice] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const [action, setAction] = useState<CurrentAction | null>(null);
  const [discovery, setDiscovery] = useState<Discovery | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sheet, setSheet] = useState<BharosaResponse | null>(null);
  const latest = useRef(0);
  const latitude = coords?.latitude;
  const longitude = coords?.longitude;
  const searchKey = `${latitude}:${longitude}:${rangeKm}`;
  const result = discovery?.key === searchKey ? discovery : null;
  const currentDevice = deviceCoords ?? knownDevice;
  const mapVisible = mapOpen && !!coords;

  useEffect(() => {
    if (!mapOpen) return;
    let active = true;
    devicePositionIfAllowed().then(position => {
      if (active) setKnownDevice(position);
    }).catch(() => {});
    return () => { active = false; };
  }, [mapOpen]);

  const load = useCallback(async () => {
    if (latitude == null || longitude == null) return;
    const id = ++latest.current;
    setDiscovery(previous => ({
      key: searchKey,
      stores: previous?.key === searchKey ? previous.stores : null,
      failed: false,
    }));
    try {
      const stores = await DiscoveryApi.nearby(latitude, longitude, rangeKm * 1000);
      if (id === latest.current) setDiscovery({ key: searchKey, stores: stores.filter(shop => shop.businessType !== "RESTAURANT"), failed: false });
    } catch {
      if (id === latest.current) {
        setDiscovery(previous => ({ key: searchKey, stores: previous?.stores ?? null, failed: true }));
      }
    }
  }, [latitude, longitude, rangeKm, searchKey]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { latest.current++; };
  }, [load]));

  useFocusEffect(useCallback(() => {
    let active = true;
    async function refreshAction() {
      const [orders, lists] = await Promise.allSettled([ReservationApi.list("ACTIVE", 0, 1), BasketApi.history()]);
      if (!active) return;
      const pickup = orders.status === "fulfilled" ? orders.value.content[0] : null;
      const basket = lists.status === "fulfilled" ? lists.value.find(item => item.status === "ACTIVE" || item.status === "PENDING_BROADCAST") : null;
      if (pickup) {
        setAction({ screen: "ReservationDetail", params: { reservationId: pickup.id }, label: "View pickup" });
      } else if (basket) {
        setAction({ screen: "BasketDetail", params: { basketId: basket.basketId }, label: "View replies" });
      } else if (orders.status === "fulfilled" && lists.status === "fulfilled") {
        setAction(null);
      }
    }
    void refreshAction();
    const timer = setInterval(refreshAction, 30000);
    return () => { active = false; clearInterval(timer); };
  }, []));

  async function locateOnMap() {
    if (showDevice) {
      setShowDevice(false);
      return;
    }
    setLocating(true);
    setLocationError(false);
    try {
      const position = await requestDevice();
      setShowDevice(!!position);
      setLocationError(!position);
    } catch {
      setLocationError(true);
    } finally {
      setLocating(false);
    }
  }

  async function openBharosa(storeId: string) {
    try {
      setSheet(await BharosaApi.forStore(storeId));
    } catch {
      toast("Couldn’t load shop details. Try again.", "urgent");
    }
  }

  function openShop(shop: NearbyStore) {
    if (shop.acceptingRequests === false) {
      void openBharosa(shop.storeId);
    } else {
      nav.navigate("PickShops", { selected: [shop.storeId], category: "GROCERY", rangeKm });
    }
  }

  function buildBasket() {
    nav.navigate("CreateBasket", { category: "GROCERY", rangeKm });
  }

  return (
    <View style={styles.screen}>
      <ShoppingAreaHeader onUpdates={() => nav.navigate("Updates")} />
      <ScrollView
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl tintColor={color.forest} refreshing={refreshing} onRefresh={async () => {
          setRefreshing(true);
          try { await load(); } finally { setRefreshing(false); }
        }} />}
      >
        <View style={[styles.layout, wide && styles.wideLayout]}>
          <View style={[styles.shopping, wide && styles.wideShopping]}>
            <View style={[styles.hero, wide && styles.wideHero]}>
              <View style={[styles.heroCopy, compact && styles.compactHeroCopy, wide && styles.wideHeroCopy]}>
                <Text accessibilityRole="header" style={[styles.heroTitle, compact && styles.compactTitle, wide && styles.wideTitle]}>Check stock nearby.</Text>
                <Text style={styles.heroBody}>Ask local shops what’s available before you head out.</Text>
                <Pressable accessibilityRole="button" onPress={() => buildBasket()} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                  <Text style={styles.primaryLabel}>Build a basket</Text><Icon name="arrow" />
                </Pressable>
              </View>
              <View style={styles.heroArt} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <Image source={basketPhoto} resizeMode="contain" style={styles.photo} accessible={false} />
              </View>
            </View>

            {action && <Pressable accessibilityRole="button" onPress={() => nav.navigate(action.screen, action.params)}
              style={({ pressed }) => [styles.continue, pressed && styles.pressed]}>
              <Text style={styles.strong}>{action.label}</Text><Icon name="arrow" />
            </Pressable>}

            <Pressable accessibilityRole="button" accessibilityLabel="Groceries, build a basket" onPress={buildBasket}
              style={({ pressed }) => [styles.category, wide && styles.wideCategory, pressed && styles.pressed]}>
              <View style={styles.categoryCopy}>
                <Text style={styles.heading}>Groceries</Text>
                <Text style={styles.detail}>From neighbourhood kiranas</Text>
                <View style={styles.categoryArrow}><Icon name="diagonal" /></View>
              </View>
              <View style={styles.categoryArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Image source={groceryPhoto} resizeMode="contain" style={styles.photo} accessible={false} />
              </View>
            </Pressable>
          </View>

          <View style={[styles.discovery, wide && styles.wideDiscovery]}>
            <View style={styles.row}>
              <Text accessibilityRole="header" style={styles.heading}>Nearby shops</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={mapVisible ? "Show shop list only" : "Show nearby map"}
                accessibilityState={{ expanded: mapVisible }} onPress={() => {
                  if (!coords) { setMapOpen(true); open(); }
                  else setMapOpen(!mapOpen);
                }} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
                <Icon name="map" /><Text style={styles.link}>{mapVisible ? "List" : "Map"}</Text>
              </Pressable>
            </View>
            <View style={styles.row}>
              <Text style={styles.detail}>Search range</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Search range, ${rangeKm} km`} accessibilityState={{ expanded: choosingRange }}
                onPress={() => setChoosingRange(!choosingRange)} style={({ pressed }) => [styles.rangeTrigger, pressed && styles.pressed]}>
                <Text style={styles.strong}>{rangeKm} km</Text><Icon name="chevron" />
              </Pressable>
            </View>
            {choosingRange && <View style={styles.rangeChoices}>
              {ranges.map(km => <Pressable key={km} accessibilityRole="button" accessibilityState={{ selected: km === rangeKm }}
                onPress={() => { setRangeKm(km); setShowDevice(false); setChoosingRange(false); }}
                style={({ pressed }) => [styles.rangeChoice, km === rangeKm && styles.rangeSelected, pressed && styles.pressed]}>
                <Text style={styles.link}>{km} km</Text>
              </Pressable>)}
            </View>}

            {coords && mapOpen && <>
              <NearbyMap coords={coords} deviceCoords={currentDevice} center={showDevice ? currentDevice : null}
                stores={result?.stores ?? []} rangeKm={rangeKm} onShopPress={openShop} />
              <View style={styles.row}>
                <Text style={[styles.detail, styles.flex]}>{showDevice ? "Viewing your current location" : `Shops within ${rangeKm} km of your pickup area`}</Text>
                <Pressable accessibilityRole="button" accessibilityState={{ busy: locating }} disabled={locating}
                  onPress={locateOnMap} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
                  <Text style={styles.link}>{locating ? "Locating…" : showDevice ? "Back to area" : "Locate me"}</Text>
                </Pressable>
              </View>
              {locationError && <Text accessibilityLiveRegion="polite" style={styles.error}>Couldn’t get your location. Check location access and try again.</Text>}
            </>}

            {loadingArea || (coords && !result?.stores && !result?.failed) ? (
              <View accessible accessibilityLabel="Loading nearby shops" accessibilityState={{ busy: true }}>
                {[1, 2].map(item => <View key={item} style={styles.skeleton} />)}
              </View>
            ) : !coords ? (
              <View style={styles.locationCard}>
                <View style={styles.locationIcon}><Icon name="store" /></View>
                <View style={styles.flex}>
                  <Text style={styles.strong}>Choose your pickup area</Text>
                  <Text style={styles.detail}>See nearby grocery shops.</Text>
                  <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
                    <Text style={styles.link}>Choose area</Text><Icon name="arrow" />
                  </Pressable>
                </View>
              </View>
            ) : null}

            {result?.failed && <View style={styles.notice}>
              <Text accessibilityLiveRegion="polite" style={styles.error}>Couldn’t refresh nearby shops.</Text>
              <Pressable accessibilityRole="button" onPress={load} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
                <Text style={styles.link}>Retry</Text>
              </Pressable>
            </View>}

            {!result?.failed && result?.stores?.length === 0 && <View style={styles.notice}>
              <Text style={styles.strong}>No shops in this range</Text>
              <Text style={styles.detail}>Try a wider range or change your pickup area.</Text>
              <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
                <Text style={styles.link}>Change pickup area</Text>
              </Pressable>
            </View>}

            {result?.stores?.map(shop => {
              const paused = shop.acceptingRequests === false;
              return <View key={shop.storeId} style={styles.shop}>
                <Pressable accessibilityRole="button" onPress={() => openShop(shop)}
                  style={({ pressed }) => [styles.shopAction, pressed && styles.pressed]}>
                  <View style={styles.flex}>
                    <Text style={styles.strong}>{shop.name}</Text>
                    <Text style={styles.detail}>{shop.distanceKm} km{paused ? " · Requests paused" : ""}</Text>
                  </View>
                  <Text style={styles.link}>{paused ? "Shop details" : "Ask shop"}</Text>
                </Pressable>
                {!!shop.knownFor && <Text style={styles.detail}>{shop.knownFor}</Text>}
                {!!shop.tags?.length && <ReputationBanner tags={shop.tags} />}
                <View style={styles.shopMeta}>
                  <BharosaBadge score={shop.bharosa} band={shop.band} onPress={() => openBharosa(shop.storeId)} />
                  {shop.reviewCount > 0 && shop.averageStars != null &&
                    <Text style={styles.detail}>{shop.averageStars}/5 · {shop.reviewCount} {shop.reviewCount === 1 ? "review" : "reviews"}</Text>}
                </View>
              </View>;
            })}
          </View>
        </View>
      </ScrollView>
      <BharosaSheet visible={!!sheet} data={sheet} onClose={() => setSheet(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  flex: { flex: 1, minWidth: 0 },
  content: { width: "100%", maxWidth: 1184, alignSelf: "center", paddingHorizontal: 14, paddingTop: 16, paddingBottom: 24 },
  layout: { gap: 20 },
  wideLayout: { flexDirection: "row", alignItems: "flex-start", gap: 28 },
  shopping: { minWidth: 0, gap: 12 },
  wideShopping: { flex: 1.65 },
  hero: { flexDirection: "row", borderRadius: 16, overflow: "hidden", backgroundColor: color.forest },
  wideHero: { minHeight: 286 },
  heroCopy: { flex: 1.5, minWidth: 0, padding: 18, gap: 10, justifyContent: "center" },
  compactHeroCopy: { flex: 1.75, paddingHorizontal: 13 },
  wideHeroCopy: { padding: 28 },
  heroTitle: { color: color.white, fontFamily: font.emphasis, fontSize: 28, letterSpacing: -.8 },
  compactTitle: { fontSize: 24 },
  wideTitle: { fontSize: 42, letterSpacing: -1.1 },
  heroBody: { color: color.canvas, fontFamily: font.body, fontSize: 14, maxWidth: 270 },
  heroArt: { flex: 1, minWidth: 0, backgroundColor: color.photo },
  photo: { position: "absolute", bottom: 0, left: 0, width: "100%", height: "100%" },
  primary: { alignSelf: "flex-start", minHeight: 48, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8, backgroundColor: color.yellow },
  primaryLabel: { color: color.ink, fontFamily: font.emphasis, fontSize: 13, flexShrink: 1 },
  heading: { color: color.ink, fontFamily: font.emphasis, fontSize: 20, letterSpacing: -.35, flexShrink: 1 },
  strong: { color: color.ink, fontFamily: font.emphasis, fontSize: 14 },
  detail: { color: color.muted, fontFamily: font.body, fontSize: 13 },
  link: { color: color.forest, fontFamily: font.emphasis, fontSize: 13, flexShrink: 1 },
  continue: { minHeight: 48, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 12, backgroundColor: color.white, borderRadius: 8 },
  category: { minWidth: 0, minHeight: 104, flexDirection: "row", overflow: "hidden", backgroundColor: color.sage, borderRadius: 12, alignItems: "flex-end" },
  wideCategory: { minHeight: 138 },
  categoryCopy: { flex: 1, alignSelf: "stretch", paddingVertical: 9, paddingLeft: 10, gap: 2 },
  categoryArrow: { flex: 1, justifyContent: "flex-end", paddingTop: 5 },
  categoryArt: { width: "41%", alignSelf: "stretch" },
  discovery: { gap: 9, borderTopWidth: 1, borderTopColor: color.divider, paddingTop: 5 },
  wideDiscovery: { flex: 1, minWidth: 0, paddingLeft: 18, borderTopWidth: 0, borderLeftWidth: 1, borderLeftColor: color.divider },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  textButton: { minHeight: 48, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 8 },
  rangeTrigger: { minHeight: 48, minWidth: 80, borderRadius: 8, borderWidth: 1, borderColor: color.divider, backgroundColor: color.white, paddingHorizontal: 8, flexDirection: "row", gap: 5, alignItems: "center", justifyContent: "space-between" },
  rangeChoices: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  rangeChoice: { minHeight: 48, paddingHorizontal: 10, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: color.divider, borderRadius: 8, backgroundColor: color.white },
  rangeSelected: { backgroundColor: color.sage, borderColor: color.forest },
  locationCard: { backgroundColor: color.white, borderWidth: 1, borderColor: color.divider, borderRadius: 12, padding: 12, flexDirection: "row", gap: 10 },
  locationIcon: { width: 36, height: 36, borderRadius: 8, backgroundColor: color.sage, alignItems: "center", justifyContent: "center" },
  secondary: { alignSelf: "flex-start", paddingHorizontal: 9, minHeight: 48, marginTop: 8, borderWidth: 1, borderColor: color.forest, borderRadius: 8, flexDirection: "row", gap: 5, alignItems: "center" },
  skeleton: { height: 54, marginBottom: 8, borderRadius: 8, backgroundColor: color.sage },
  notice: { paddingHorizontal: 12, paddingVertical: 8, gap: 4, backgroundColor: color.white, borderRadius: 8 },
  error: { color: color.error, fontFamily: font.body, fontSize: 13 },
  shop: { borderBottomWidth: 1, borderColor: color.divider, paddingBottom: 10, gap: 4 },
  shopAction: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48 },
  shopMeta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  pressed: { opacity: .75 },
});
