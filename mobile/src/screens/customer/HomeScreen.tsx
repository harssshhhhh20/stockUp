import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Keyboard, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useFocusEffect, useIsFocused, useNavigation } from "@react-navigation/native";
import Svg, { Path } from "react-native-svg";
import { NearbyMap } from "../../components/NearbyMap";
import { MapShopDetails } from "../../components/MapShopDetails";
import { ShopRangePicker } from "../../components/ShopRangePicker";
import { matchShopNames, useNearbyShops } from "../../lib/shopDiscovery";
import { formatShopDistance } from "../../lib/placeAddress";
import { ShoppingAreaHeader } from "../../components/ShoppingAreaHeader";
import { BasketApi, ReservationApi } from "../../api/endpoints";
import type { NearbyStore } from "../../api/types";
import { useShoppingArea } from "../../state/ShoppingArea";
import { homeColor as color, homeFont as font } from "../../theme/customerHome";
import { useMotionEnabled } from "../../theme/motion";
import { frost } from "../../theme/tokens";

const groceryPhoto = require("../../../assets/customer-home/groceries.jpg");
const suggestionLimit = 3;
const paths = {
  arrow: "M4 12h15m-6-6 6 6-6 6",
  search: "M15.5 15.5 21 21M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
} as const;

function Icon({ name }: { name: keyof typeof paths }) {
  return <Svg accessible={false} width={18} height={18} viewBox="0 0 24 24">
    <Path d={paths[name]} fill="none" stroke={color.plum} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

const headline = "Check stock nearby.";

function HomeHeadline({ compact, wide }: { compact: boolean; wide: boolean }) {
  const motion = useMotionEnabled();
  const focused = useIsFocused();
  const [length, setLength] = useState(headline.length);

  useEffect(() => {
    if (!motion || !focused) return;
    let nextLength = headline.length;
    let direction = -1;
    let timer: ReturnType<typeof setTimeout>;

    function step() {
      nextLength += direction;
      setLength(nextLength);
      if (nextLength === 0 || nextLength === headline.length) direction *= -1;
      const delay = nextLength === headline.length ? 2400 : nextLength === 0 ? 360 : direction > 0 ? 85 : 55;
      timer = setTimeout(step, delay);
    }

    setLength(headline.length);
    timer = setTimeout(step, 2400);
    return () => clearTimeout(timer);
  }, [motion, focused]);

  const visibleLength = motion && focused ? length : headline.length;

  return (
    <Text accessibilityRole="header" accessibilityLabel={headline}
      numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}
      style={[styles.heroTitle, compact && styles.compactTitle, wide && styles.wideTitle]}>
      {headline.slice(0, visibleLength)}
      <Text style={styles.hiddenText}>{headline.slice(visibleLength)}</Text>
    </Text>
  );
}

type CurrentAction = { screen: "ReservationDetail" | "BasketDetail"; params: Record<string, string>; label: string };

export function HomeScreen() {
  const nav = useNavigation<any>();
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 840;
  const compact = width < 370;
  const stackHero = width < 320 || fontScale > 1.25;
  const { coords, requestDevice, open, rangeMeters, setRangeMeters } = useShoppingArea();
  const { shops, currentDevice, searchArea, reload, loading, failed } = useNearbyShops(rangeMeters);
  const [shopQuery, setShopQuery] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [showDevice, setShowDevice] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const [action, setAction] = useState<CurrentAction | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const query = shopQuery.trim();
  const matchingShops = useMemo(() => matchShopNames(shops, query), [query, shops]);
  const showSuggestions = suggestionsOpen && !!query && matchingShops.length > 0;
  const selectedShop = matchingShops.find(shop => shop.storeId === selectedShopId);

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
    Keyboard.dismiss();
    setLocating(true);
    setLocationError(false);
    try {
      const position = await requestDevice();
      setShowDevice(!!position && !!coords);
      setLocationError(!position);
    } catch {
      setLocationError(true);
    } finally {
      setLocating(false);
    }
  }

  const openShop = useCallback((shop: NearbyStore) => {
    setSuggestionsOpen(false);
    Keyboard.dismiss();
    setSelectedShopId(shop.storeId);
  }, []);

  function buildBasket() {
    nav.navigate("CreateBasket", { category: "GROCERY", rangeMeters });
  }

  return (
    <View style={styles.screen}>
      <ShoppingAreaHeader onUpdates={() => nav.navigate("Updates")} />
      <ScrollView
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl tintColor={color.plum} refreshing={refreshing} onRefresh={async () => {
          setRefreshing(true);
          try { await reload(); } finally { setRefreshing(false); }
        }} />}
      >
        <View style={styles.hero}>
          <View style={[styles.heroCopy, compact && styles.compactHeroCopy, wide && styles.wideHeroCopy]}>
            <HomeHeadline compact={compact} wide={wide} />
            <View style={[styles.heroRow, stackHero && styles.stackedHero]}>
              <View style={[styles.heroDetails, stackHero && styles.stackedHeroDetails]}>
                <Text style={styles.heroBody}>Ask local shops what’s available before you head out.</Text>
                <Pressable accessibilityRole="button" onPress={buildBasket} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                  <Text style={styles.primaryLabel}>Build a basket</Text><Icon name="arrow" />
                </Pressable>
              </View>
              <Image source={groceryPhoto} resizeMode="cover" accessible={false}
                style={[styles.heroPhoto, compact && styles.compactHeroPhoto, wide && styles.wideHeroPhoto]} />
            </View>
          </View>
        </View>

        <View style={styles.mapCard}>
          <View style={styles.mapCanvas}>
            <NearbyMap coords={searchArea} deviceCoords={currentDevice} center={showDevice ? currentDevice : null}
              stores={matchingShops} rangeMeters={rangeMeters} onShopPress={openShop} />
            <View style={styles.mapSearchOverlay}>
              <View style={styles.mapSearch}>
                <Icon name="search" />
                <TextInput accessibilityLabel="Search shops on map" placeholder="Search shops"
                  accessibilityState={{ expanded: showSuggestions }}
                  placeholderTextColor={color.muted} returnKeyType="search" autoCorrect={false}
                  value={shopQuery} style={styles.mapSearchInput}
                  onFocus={() => setSuggestionsOpen(true)}
                  onChangeText={value => { setShopQuery(value); setSuggestionsOpen(true); }}
                  onSubmitEditing={() => setSuggestionsOpen(false)} />
                {!!shopQuery && (
                  <Pressable accessibilityRole="button" accessibilityLabel="Clear shop search"
                    onPress={() => setShopQuery("")} style={styles.clearSearch}>
                    <Text style={styles.link}>Clear</Text>
                  </Pressable>
                )}
              </View>
              {showSuggestions && (
                <ScrollView accessibilityRole="list" accessibilityLabel="Suggested shops"
                  keyboardShouldPersistTaps="handled" nestedScrollEnabled style={styles.mapSuggestions}>
                  {matchingShops.slice(0, suggestionLimit).map(shop => (
                    <View key={shop.storeId} accessibilityRole="listitem">
                      <Pressable accessibilityRole="button"
                        accessibilityLabel={`Open shop details for ${shop.name}, ${[shop.city, formatShopDistance(shop.distanceKm)].filter(Boolean).join(", ")}`}
                        onPress={() => { setShopQuery(shop.name); openShop(shop); }}
                        style={({ pressed }) => [styles.mapSuggestion, pressed && styles.rangeSelected]}>
                        <Text style={styles.strong}>{shop.name}</Text>
                        <Text style={styles.detail}>{[shop.city, formatShopDistance(shop.distanceKm)].filter(Boolean).join(" · ")}</Text>
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>
          </View>
          <View style={styles.mapControls}>
            <View style={styles.row}>
              <Text style={[styles.detail, styles.flex]}>
                {coords ? "Range from pickup area" : currentDevice ? "Range from your location" : "Search range"}
              </Text>
              <Pressable accessibilityRole="button" accessibilityState={{ busy: locating }} disabled={locating}
                onPress={locateOnMap} style={styles.textButton}>
                <Text style={styles.link}>{locating ? "Locating…" : showDevice ? "Back to area" : "Locate me"}</Text>
              </Pressable>
            </View>
            <ShopRangePicker meters={rangeMeters} onChange={meters => {
              setRangeMeters(meters);
              setShowDevice(false);
            }} />
            {loading && <Text style={styles.detail}>Finding shops…</Text>}
            {failed && <Pressable accessibilityRole="button" onPress={reload} style={styles.textButton}>
              <Text style={styles.error}>Couldn’t load shops. Retry</Text>
            </Pressable>}
            {!loading && !searchArea && <Pressable accessibilityRole="button" onPress={open} style={styles.textButton}>
              <Text style={styles.link}>Choose pickup area</Text>
            </Pressable>}
            {!loading && !failed && !!searchArea && matchingShops.length === 0 && (
              <Text accessibilityLiveRegion="polite" style={styles.detail}>
                {query ? "No matching shops in this range." : "No shops in this range."}
              </Text>
            )}
            {!!query && matchingShops.length > 0 && (
              <Text accessibilityLiveRegion="polite" style={styles.detail}>{matchingShops.length === 1
                ? "1 matching shop" : `${matchingShops.length} matching shops`}</Text>
            )}
            {locationError && <Text accessibilityLiveRegion="polite" style={styles.error}>
              Couldn’t get your location. Check location access and try again.
            </Text>}
          </View>
        </View>

        {action && <Pressable accessibilityRole="button" onPress={() => nav.navigate(action.screen, action.params)}
          style={({ pressed }) => [styles.continue, pressed && styles.pressed]}>
          <Text style={styles.strong}>{action.label}</Text><Icon name="arrow" />
        </Pressable>}

      </ScrollView>
      {selectedShop && (
        <MapShopDetails shop={selectedShop} onClose={() => setSelectedShopId(null)}
          onBuildBasket={() => {
            setSelectedShopId(null);
            nav.navigate("CreateBasket", { category: "GROCERY", rangeMeters, storeIds: [selectedShop.storeId],
              targetShop: { id: selectedShop.storeId, name: selectedShop.name } });
          }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  content: { width: "100%", maxWidth: 740, alignSelf: "center", paddingHorizontal: 14, paddingTop: 8, paddingBottom: 24, gap: 12 },
  hero: { borderRadius: 16, borderWidth: 1, borderColor: frost.edge, backgroundColor: frost.panel },
  heroCopy: { minWidth: 0, padding: 22, gap: 10 },
  compactHeroCopy: { padding: 16 },
  wideHeroCopy: { padding: 30 },
  heroTitle: { color: color.ink, fontFamily: font.display, fontSize: 28, letterSpacing: -0.5 },
  compactTitle: { fontSize: 24 },
  wideTitle: { fontSize: 32 },
  hiddenText: { color: "transparent" },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  stackedHero: { flexDirection: "column", alignItems: "stretch" },
  heroDetails: { flex: 1, minWidth: 0, gap: 10 },
  stackedHeroDetails: { flex: 0 },
  heroBody: { color: color.muted, fontFamily: font.body, fontSize: 15, maxWidth: 285 },
  heroPhoto: { width: 112, height: 112, borderRadius: 12, alignSelf: "center" },
  compactHeroPhoto: { width: 84, height: 84 },
  wideHeroPhoto: { width: 128, height: 128 },
  primary: {
    alignSelf: "flex-start", maxWidth: "100%", minHeight: 48, flexDirection: "row",
    alignItems: "center", justifyContent: "center", gap: 8,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: color.gold,
  },
  primaryLabel: {
    color: color.ink, fontFamily: font.emphasis, fontSize: 13, lineHeight: 18,
    includeFontPadding: false, flexShrink: 1,
  },
  strong: { color: color.ink, fontFamily: font.emphasis, fontSize: 14 },
  detail: { color: color.muted, fontFamily: font.body, fontSize: 13 },
  link: { color: color.plum, fontFamily: font.emphasis, fontSize: 13, flexShrink: 1 },
  continue: { minHeight: 48, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 12, backgroundColor: frost.header, borderRadius: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  mapCard: { borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: frost.edge, backgroundColor: frost.panel },
  mapCanvas: { position: "relative" },
  mapSearchOverlay: { position: "absolute", left: 10, right: 10, top: 10, zIndex: 1, gap: 4 },
  mapSearch: {
    minHeight: 48,
    flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 12, paddingRight: 8,
    backgroundColor: color.white, borderColor: color.divider, borderWidth: 1, borderRadius: 10,
  },
  mapSearchInput: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 8, color: color.ink,
    fontFamily: font.body, fontSize: 16 },
  clearSearch: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  mapSuggestions: {
    maxHeight: 164, backgroundColor: color.white, borderColor: color.divider, borderWidth: 1, borderRadius: 10,
  },
  mapSuggestion: { minHeight: 48, justifyContent: "center", paddingVertical: 6, paddingHorizontal: 12 },
  mapControls: { paddingHorizontal: 12, paddingBottom: 12, gap: 4 },
  textButton: { minHeight: 48, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 8 },
  rangeSelected: { backgroundColor: color.sage, borderColor: color.plum },
  error: { color: color.error, fontFamily: font.body, fontSize: 13 },
  pressed: { opacity: .75 },
});
