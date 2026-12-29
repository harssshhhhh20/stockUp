import { useCallback, useEffect, useMemo, useState } from "react";
import { Animated, Keyboard, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NearbyMap } from "../../components/NearbyMap";
import type { ShopPinOrigin } from "../../components/NearbyMap.shared";
import { MapShopDetails } from "../../components/MapShopDetails";
import { useNearbyShops } from "../../lib/shopDiscovery";
import { formatShopDistance } from "../../lib/placeAddress";
import { ShoppingAreaHeader } from "../../components/ShoppingAreaHeader";
import { BasketApi, ReservationApi } from "../../api/endpoints";
import type { NearbyStore } from "../../api/types";
import { useShoppingArea } from "../../state/ShoppingArea";
import { homeColor as color, homeFont as font } from "../../theme/customerHome";
import { color as tokens, radius, spacing, type } from "../../theme/tokens";
import { CustomerIcon, PickupSelector, DiscoverySkeleton } from "../../components/CustomerUI";
import { defaultShopFilters, filterShops, FilterButton, ShopFilterSheet } from "../../components/DiscoveryFilters";
import { NearbyShopRow } from "../../components/NearbyShopRow";
import { PickupRadiusSheet } from "../../components/PickupRadiusSheet";
import { useLaunchReveal } from "../../components/LaunchAnimation";
import { FadeIn, PressableScale } from "../../components/Motion";
import { Text as StockUpText } from "../../components/Text";
import { selectionFeedback } from "../../lib/interactionFeedback";

const suggestionLimit = 3;
type CurrentAction = { screen: "ReservationDetail" | "BasketDetail"; params: Record<string, string>; label: string };

export function HomeScreen() {
  const nav = useNavigation<any>();
  const pickupReveal = useLaunchReveal(0.02, 0.33);
  const basketReveal = useLaunchReveal(0.12, 0.48);
  const searchReveal = useLaunchReveal(0.22, 0.58);
  const mapReveal = useLaunchReveal(0.31, 0.78);
  const radiusReveal = useLaunchReveal(0.48, 0.93);
  const { width, height, fontScale } = useWindowDimensions();
  const [usableHeight, setUsableHeight] = useState(height);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  useEffect(() => {
    const viewport = Platform.OS === "web" ? window.visualViewport : undefined;
    if (!viewport) return;
    const resize = () => setKeyboardOpen(viewport.height < window.innerHeight - 120);
    viewport.addEventListener("resize", resize);
    return () => viewport.removeEventListener("resize", resize);
  }, []);
  const accessibleLayout = fontScale > 1.2 || height < 540 || usableHeight < 440 || keyboardOpen;
  const wide = !accessibleLayout && (width >= 960 || (width >= 640 && width > height));
  const compact = !wide && height < 720;
  const [listView, setListView] = useState(false);
  const { coords, requestDevice, rangeMeters, setRangeMeters } = useShoppingArea();
  const { shops, currentDevice, searchArea, reload, loading, failed } = useNearbyShops(rangeMeters);
  const [filters, setFilters] = useState(defaultShopFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const shopQuery = filters.query;
  const setShopQuery = (value: string) => setFilters(current => ({ ...current, query: value }));
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [selection, setSelection] = useState<{ id: string; origin?: ShopPinOrigin } | null>(null);
  const selectedShopId = selection?.id;
  const [showDevice, setShowDevice] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const [action, setAction] = useState<CurrentAction | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const query = shopQuery.trim();
  const matchingShops = useMemo(() => filterShops(shops, filters), [filters, shops]);
  const showSuggestions = suggestionsOpen && !!query && matchingShops.length > 0;
  const selectedShop = shops.find(shop => shop.storeId === selectedShopId);

  useEffect(() => { setShowDevice(false); }, [coords?.latitude, coords?.longitude]);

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

  const openShop = useCallback((shop: NearbyStore, origin?: ShopPinOrigin) => {
    setSuggestionsOpen(false);
    Keyboard.dismiss();
    setSelection({ id: shop.storeId, origin });
    selectionFeedback();
  }, []);

  function buildBasket() {
    nav.navigate("CreateBasket", { category: "GROCERY" });
  }

  const changeRange = (meters: number) => { setRangeMeters(meters); setShowDevice(false); };
  const toggleList = () => { Keyboard.dismiss(); setSuggestionsOpen(false); setListView(value => !value); };
  const refresh = async () => {
    setRefreshing(true);
    try { await reload(); } finally { setRefreshing(false); }
  };
  const filterCount = Number(filters.availability !== "all") + Number(filters.sort !== "recommended");

  const workspace = (
      <View style={[styles.content, accessibleLayout && styles.scrollContent]} testID="home-workspace">
        <View style={styles.top}>
          <Animated.View style={pickupReveal}><PickupSelector /></Animated.View>
          <Animated.View style={basketReveal}>
            <FadeIn duration={250} from={8}>
              <PressableScale accessibilityLabel="Build a basket" accessibilityHint="Check availability at nearby shops"
                onPress={buildBasket} style={styles.basketButton} scaleTo={0.97}>
                <CustomerIcon name="basket" size={22} />
                <View style={styles.basketCopy}>
                  <StockUpText variant="h3">Build a basket</StockUpText>
                  <StockUpText variant="caption" style={styles.basketSubtitle}>{compact ? "Check stock nearby" : "Ask nearby shops what’s available"}</StockUpText>
                </View>
                <View style={styles.basketAction}><CustomerIcon name="arrow" tint={color.white} size={18} /></View>
              </PressableScale>
            </FadeIn>
          </Animated.View>

          <Animated.View style={[styles.intro, searchReveal]}>
            <Text accessibilityRole="header" style={styles.heading}>Nearby shops</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={listView ? "Map view" : "List view"}
              onPress={toggleList} style={styles.textButton}>
              <CustomerIcon name={listView ? "map" : "list"} />
              <Text style={styles.link}>{listView ? "View map" : "View list"}</Text>
            </Pressable>
          </Animated.View>
          <Animated.View style={[styles.searchRow, searchReveal]}>
            <View style={styles.mapSearch}>
              <CustomerIcon name="search" tint={color.muted} />
              <TextInput accessibilityLabel="Search shops on map" placeholder="Search shops"
                accessibilityState={{ expanded: showSuggestions }} placeholderTextColor={tokens.neutral.inkFaint}
                value={shopQuery} style={styles.mapSearchInput} returnKeyType="search" autoCorrect={false}
                onFocus={() => setSuggestionsOpen(true)}
                onChangeText={value => { setShopQuery(value); setSuggestionsOpen(true); }}
                onSubmitEditing={() => setSuggestionsOpen(false)} />
              {!!shopQuery && <Pressable accessibilityRole="button" accessibilityLabel="Clear shop search"
                onPress={() => setShopQuery("")} style={styles.clearSearch}><Text style={styles.link}>Clear</Text></Pressable>}
            </View>
            <FilterButton count={filterCount} iconOnly onPress={() => {
              Keyboard.dismiss(); setSuggestionsOpen(false); setFiltersOpen(true);
            }} />
          </Animated.View>
        </View>
        <View style={[styles.workspace, wide && styles.workspaceWide, accessibleLayout && styles.scrollContent]}>
          <Animated.View style={[styles.mapCanvas, accessibleLayout && styles.readableMap, mapReveal]} testID="home-map-region">
            <FadeIn key={listView ? "list" : "map"} from={0} style={styles.mapContent}>
              {listView ? (
                <ScrollView style={styles.mapContent} nestedScrollEnabled keyboardShouldPersistTaps="handled"
                  refreshControl={<RefreshControl tintColor={color.plum} refreshing={refreshing} onRefresh={refresh} />}>
                  {loading && !matchingShops.length && <DiscoverySkeleton label="Finding shops" />}
                  {matchingShops.map(shop => <NearbyShopRow key={shop.storeId} shop={shop} onOpen={origin => openShop(shop, origin)} />)}
                  {!loading && !failed && searchArea && !matchingShops.length &&
                    <Text style={styles.listEmpty}>{query ? "No shops match your search." : "No shops in this range."}</Text>}
                </ScrollView>
              ) : (
                <>
                  {rangeMeters == null ? <DiscoverySkeleton label="Finding shops" /> : <NearbyMap coords={searchArea} deviceCoords={currentDevice} center={showDevice ? currentDevice : null}
                    stores={matchingShops} rangeMeters={rangeMeters} onShopPress={openShop}
                    selectedStoreId={selectedShopId ?? undefined} height="100%" />}
                  <Pressable accessibilityRole="button" accessibilityLabel={showDevice ? "Back to pickup area" : "Locate me"}
                    accessibilityState={{ busy: locating }} disabled={locating} onPress={locateOnMap}
                    style={({ pressed }) => [styles.locate, (pressed || showDevice) && styles.selected]}>
                    <CustomerIcon name={showDevice ? "pin" : "locate"} size={21} />
                  </Pressable>
                </>
              )}
            </FadeIn>
            {failed && <Pressable accessibilityRole="button" onPress={refresh} style={styles.mapNotice}>
              <Text style={styles.error}>Couldn’t load shops. Retry</Text>
            </Pressable>}
            {locationError && !failed && <Text accessibilityLiveRegion="polite" style={[styles.mapNotice, styles.error]}>
              Couldn’t get your location. Check location access.
            </Text>}
            {showSuggestions && <ScrollView keyboardShouldPersistTaps="handled" accessibilityRole="list" accessibilityLabel="Suggested shops" style={styles.suggestions}>
              {matchingShops.slice(0, suggestionLimit).map(shop => <Pressable key={shop.storeId} accessibilityRole="button"
                accessibilityLabel={`Open shop details for ${shop.name}`}
                onPress={() => { setShopQuery(shop.name); openShop(shop); }} style={styles.suggestion}>
                <Text style={styles.strong}>{shop.name}</Text>
                <Text style={styles.detail}>{[shop.city, formatShopDistance(shop.distanceKm)].filter(Boolean).join(" · ")}</Text>
              </Pressable>)}
            </ScrollView>}
          </Animated.View>
          <Animated.View style={[styles.tools, wide && styles.toolsWide, radiusReveal]} testID="home-pickup-controls">
            <PickupRadiusSheet meters={rangeMeters} count={!loading && !failed && searchArea ? matchingShops.length : undefined}
              loading={loading || refreshing} onChange={changeRange} />
          </Animated.View>
        </View>
      </View>
  );
  return (
    <View style={styles.screen} onLayout={event => setUsableHeight(event.nativeEvent.layout.height)}>
      <ShoppingAreaHeader onUpdates={() => nav.navigate("Updates")} shortcut={action ? {
        label: action.label,
        icon: <CustomerIcon name={action.screen === "ReservationDetail" ? "receipt" : "list"} />,
        onPress: () => nav.navigate(action.screen, action.params),
      } : undefined} />
      <ScrollView style={styles.mapContent} contentContainerStyle={!accessibleLayout && styles.fixedContent}
        scrollEnabled={accessibleLayout} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {workspace}
      </ScrollView>
      {filtersOpen && <ShopFilterSheet value={filters} onChange={setFilters} onClose={() => setFiltersOpen(false)} showSearch={false}
        onRefresh={() => { setFiltersOpen(false); void refresh(); }} />}
      {selectedShop && <MapShopDetails key={selectedShop.storeId} shop={selectedShop} origin={selection?.origin} onClose={() => setSelection(null)}
        onBuildBasket={() => {
          setSelection(null);
          nav.navigate("CreateBasket", { category: "GROCERY", storeIds: [selectedShop.storeId],
            targetShop: { id: selectedShop.storeId, name: selectedShop.name } });
        }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, minHeight: 0, width: "100%", maxWidth: 1060, alignSelf: "center" },
  fixedContent: { flex: 1 },
  scrollContent: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  readableMap: { flexGrow: 0, flexShrink: 0, flexBasis: 220, minHeight: 220 },
  top: { paddingHorizontal: spacing.md, paddingTop: spacing.xxs, paddingBottom: spacing.xs, gap: spacing.xxs, flexShrink: 0 },
  intro: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  heading: { flex: 1, color: color.ink, fontFamily: font.emphasis, ...type.h2, letterSpacing: -0.4 },
  workspace: { flex: 1, minHeight: 0, paddingHorizontal: spacing.md, paddingBottom: spacing.xs, gap: spacing.xs },
  workspaceWide: { flexDirection: "row", gap: spacing.sm, paddingBottom: spacing.sm },
  tools: { flexShrink: 0, zIndex: 3, alignSelf: "stretch" },
  toolsWide: { width: "40%", maxWidth: 340, alignSelf: "flex-end" },
  mapCanvas: { flex: 1, position: "relative", minWidth: 0, minHeight: 0, borderRadius: radius.lg, overflow: "hidden", backgroundColor: color.canvas },
  mapContent: { flex: 1, minHeight: 0 },
  mapNotice: { position: "absolute", top: spacing.xs, left: spacing.xs, right: spacing.xs, zIndex: 2,
    padding: spacing.xs, borderRadius: radius.md, backgroundColor: color.white },
  searchRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  mapSearch: { flex: 1, minHeight: 46, flexDirection: "row", alignItems: "center", gap: spacing.xs,
    paddingHorizontal: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: color.divider, backgroundColor: color.white },
  mapSearchInput: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: spacing.xs, color: color.ink, fontFamily: font.body, fontSize: type.body.fontSize },
  clearSearch: { minHeight: 44, justifyContent: "center" },
  suggestions: { position: "absolute", top: spacing.xxs, left: spacing.lg, right: spacing.lg, maxHeight: "85%",
    zIndex: 4, backgroundColor: color.white, borderRadius: radius.md, borderWidth: 1, borderColor: color.divider },
  suggestion: { minHeight: 48, paddingHorizontal: spacing.sm, justifyContent: "center" },
  locate: { position: "absolute", right: spacing.md, bottom: spacing.md, width: 46, height: 46,
    alignItems: "center", justifyContent: "center", borderRadius: radius.pill, borderWidth: 1,
    borderColor: color.divider, backgroundColor: color.white },
  selected: { backgroundColor: color.sage },
  textButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.xxs },
  strong: { color: color.ink, fontFamily: font.emphasis, fontSize: 14 },
  detail: { color: color.muted, fontFamily: font.body, fontSize: 13 },
  link: { color: color.plum, fontFamily: font.emphasis, fontSize: 14 },
  listEmpty: { color: color.muted, fontFamily: font.body, fontSize: 14, padding: spacing.lg },
  error: { color: color.error, fontFamily: font.body, fontSize: 13 },
  basketAction: { width: 32, height: 32, backgroundColor: color.ink, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  basketButton: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: spacing.xs,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xxs, borderRadius: radius.lg, backgroundColor: color.gold },
  basketCopy: { flex: 1, minWidth: 0 },
  basketSubtitle: { textTransform: "none", letterSpacing: 0 },
});
