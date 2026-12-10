import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Text } from "../../components/Text";
import { Card } from "../../components/Card";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { NearbyMap } from "../../components/NearbyMap";
import { BharosaBadge } from "../../components/BharosaBadge";
import { ReputationBanner } from "../../components/ReputationBanner";
import { BharosaSheet } from "../../components/BharosaSheet";
import { FadeIn, PressableScale } from "../../components/Motion";
import { BasketApi, BharosaApi, DiscoveryApi, ReservationApi } from "../../api/endpoints";
import { BharosaResponse, NearbyStore } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import { ShoppingAreaHeader } from "../../components/ShoppingAreaHeader";
import { devicePositionIfAllowed, type Coords } from "../../state/useLocation";
import { useShoppingArea } from "../../state/ShoppingArea";
import { color, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";

/**
 * The shopper's home.
 *
 * Order of the page is the order of the decision: where am I → what's around me
 * → why would I pick one → ask them. The map orients; the list decides.
 */
export function HomeScreen() {
  const nav = useNavigation<any>();
  const [action, setAction] = useState<{screen:string; params:Record<string,string>; label:string} | null>(null);
  const { profile } = useAuth();
  const { coords, deviceCoords, requestDevice, open } = useShoppingArea();
  const [rangeKm, setRangeKm] = useState(3);
  const [knownDevice, setKnownDevice] = useState<Coords | null>(null);
  const [showDevice, setShowDevice] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const currentDevice = deviceCoords ?? knownDevice;

  useFocusEffect(useCallback(() => {
    let active = true;
    devicePositionIfAllowed().then(position => { if (active) setKnownDevice(position); }).catch(() => {});
    return () => { active = false; };
  }, []));

  async function locateOnMap() {
    if (showDevice) {
      setShowDevice(false);
      return;
    }
    setLocating(true);
    setLocationError(false);
    const position = await requestDevice();
    setShowDevice(!!position);
    setLocationError(!position);
    setLocating(false);
  }
  const latest = React.useRef(0);

  const [stores, setStores] = useState<NearbyStore[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sheet, setSheet] = useState<BharosaResponse | null>(null);

  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(async () => {
    const id = ++latest.current;
    if (!coords) return;
    try {
      const nearby = await DiscoveryApi.nearby(coords.latitude, coords.longitude, rangeKm * 1000);
      if (id !== latest.current) return;
      setStores(nearby);
      setLoadFailed(false);
    } catch {
      if (id === latest.current) setLoadFailed(true);
    }
  }, [coords, rangeKm]);

  useFocusEffect(
    useCallback(() => {
      setStores(null);
      setLoadFailed(false);
      load();
      return () => { latest.current++; };
    }, [load])
  );

  useFocusEffect(useCallback(() => {
    let active = true;
    async function refreshAction() {
      const [orders, lists] = await Promise.allSettled([ReservationApi.list("ACTIVE",0,1), BasketApi.history()]);
      if (!active) return;
      const pickup = orders.status === "fulfilled" && orders.value.content[0];
      const basket = lists.status === "fulfilled" && lists.value.find(b => ["ACTIVE","PENDING_BROADCAST"].includes(b.status));
      setAction(pickup ? { screen:"ReservationDetail", params:{reservationId:pickup.id}, label:"Show pickup code" }
        : basket ? { screen:"BasketDetail", params:{basketId:basket.basketId}, label:"View replies" } : null);
    }
    refreshAction();
    const timer = setInterval(refreshAction, 30000);
    return () => { active = false; clearInterval(timer); };
  }, []));
  async function openBharosa(storeId: string) {
    try {
      setSheet(await BharosaApi.forStore(storeId));
    } catch {
      /* a missing score shouldn't interrupt browsing */
    }
  }

  const openShop = useCallback((shop: NearbyStore) => {
    if (shop.acceptingRequests === false) {
      openBharosa(shop.storeId);
    } else if (shop.businessType === "RESTAURANT") {
      nav.navigate("StoreMenu", { storeId: shop.storeId, storeName: shop.name, rangeKm });
    } else {
      nav.navigate("PickShops", { selected: [shop.storeId], category: "GROCERY", rangeKm });
    }
  }, [nav, rangeKm]);

  const firstName = profile?.firstName?.trim();
  const greeting = firstName ? `Hi ${firstName}` : "Hi there";

  return (
    <View style={styles.flex}>
      <ShoppingAreaHeader />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          contentWidth.column,
          { paddingTop: spacing.md },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <FadeIn>
          <Text variant="h1">{greeting}</Text>
          <Text variant="body" color={color.neutral.inkMuted}>
            What do you need today?
          </Text>
        </FadeIn>

        <FadeIn index={2}>
          <View style={styles.actions}>
            <Button
              label={action?.label ?? "Create a list"}
              onPress={() => action ? nav.navigate(action.screen, action.params) : nav.navigate("CreateBasket", { rangeKm })}
            />
            {/* Only offered where there's a restaurant to answer it. */}
            {stores?.some((s) => s.businessType === "RESTAURANT") ? (
              <Button
                label="🍽️  Order from restaurants"
                variant="secondary"
                onPress={() => nav.navigate("CreateBasket", { category: "FOOD", rangeKm })}
              />
            ) : null}
          </View>
        </FadeIn>

        <FadeIn index={1}>
          <View style={styles.mapSection}>
            <Text variant="h2">Search range</Text>
            <View style={styles.ranges}>
              {[1, 3, 5, 10].map(km => (
                <Pressable key={km} accessibilityRole="button" accessibilityState={{ selected: rangeKm === km }}
                  onPress={() => { setRangeKm(km); setShowDevice(false); }}
                  style={[styles.range, rangeKm === km && styles.rangeActive]}>
                  <Text weight="semibold" color={rangeKm === km ? color.brand[700] : color.neutral.inkMuted}>{km} km</Text>
                </Pressable>
              ))}
            </View>
            <NearbyMap coords={coords} deviceCoords={currentDevice} center={showDevice ? currentDevice : null}
              stores={stores ?? []} rangeKm={rangeKm} onShopPress={openShop} />
            {coords && <View style={styles.mapActions}>
              <Text variant="bodySm" color={color.neutral.inkMuted} style={styles.name}>
                {showDevice ? "Viewing your current location" : `Shops within ${rangeKm} km of your selected area`}
              </Text>
              <Button fullWidth={false} variant="ghost" label={showDevice ? "Back to area" : "Locate me"}
                loading={locating} onPress={locateOnMap} />
            </View>}
            {locationError && <Text variant="bodySm" color={color.status.urgent.strong}>Allow location access to show your position.</Text>}
          </View>
        </FadeIn>

        <FadeIn index={3}>
          <View style={styles.sectionHead}>
            <Text variant="h2">Shops around you</Text>
            {stores?.length ? (
              <Text variant="bodySm" color={color.neutral.inkFaint}>
                most dependable first
              </Text>
            ) : null}
          </View>
        </FadeIn>

        {!coords ? (<Button label="Choose pickup area" variant="secondary" onPress={open} />) : loadFailed ? (
          <EmptyState emoji="📍" title="Couldn’t load nearby shops" action={<Button label="Retry" onPress={load} />} />
        ) : stores === null ? (
          <ActivityIndicator style={styles.loader} color={color.brand[500]} />
        ) : stores.length === 0 ? (
          <EmptyState
            emoji="🏪"
            title="No shops nearby yet"
            body="Try a wider range or change your shopping area."
          />
        ) : (
          stores.map((s, i) => (
            <FadeIn key={s.storeId} index={4 + i}>
              <PressableScale
                onPress={() => openShop(s)}
                accessibilityLabel={
                  s.businessType === "RESTAURANT"
                    ? `${s.name}, restaurant, Bharosa ${s.bharosa}. Opens the menu.`
                    : `${s.name}, Bharosa ${s.bharosa}`
                }
              >
                <Card elevated>
                  {s.tags?.length ? <ReputationBanner tags={s.tags} /> : null}

                  <View style={styles.rowBetween}>
                    <Text variant="h3" style={styles.name}>
                      {s.name}
                    </Text>
                    <Text variant="bodySm" color={color.neutral.inkFaint}>
                      {s.acceptingRequests === false ? "Paused · " : ""}{s.distanceKm} km
                    </Text>
                  </View>

                  {s.businessType === "RESTAURANT" ? (
                    <Text variant="bodySm" weight="semibold" color={color.brand[600]}>
                      🍽️ Restaurant · tap to see the menu
                    </Text>
                  ) : null}

                  {/* The 'why', derived from behaviour — never a shop's own claim. */}
                  <Text variant="bodySm" color={color.neutral.inkMuted}>
                    {s.knownFor}
                  </Text>

                  <View style={styles.metaRow}>
                    <BharosaBadge
                      score={s.bharosa}
                      band={s.band}
                      onPress={() => openBharosa(s.storeId)}
                    />
                    {s.reviewCount > 0 && s.averageStars != null ? (
                      <Text variant="bodySm" color={color.neutral.inkFaint}>
                        ★ {s.averageStars} · {s.reviewCount} review
                        {s.reviewCount === 1 ? "" : "s"}
                      </Text>
                    ) : null}
                  </View>
                </Card>
              </PressableScale>
            </FadeIn>
          ))
        )}
      </ScrollView>

      <BharosaSheet visible={!!sheet} data={sheet} onClose={() => setSheet(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: color.neutral.background },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.sm,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: spacing.sm,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  name: { flex: 1 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: 2,
  },
  locationCard: {
    borderColor: color.status.attention.base,
    borderWidth: 1.5,
    gap: spacing.xs,
  },
  loader: { marginTop: spacing.xl },
  actions: { gap: spacing.xs },
  mapSection: { gap: 8 },
  mapActions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 4 },
  ranges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  range: { paddingHorizontal: 12, minHeight: 44, flexGrow: 1, alignItems: "center", justifyContent: "center",
    borderRadius: radius.pill, borderColor: color.neutral.border, borderWidth: 1, backgroundColor: color.neutral.surface },
  rangeActive: { backgroundColor: color.brand[100], borderColor: color.brand[500] },
});
