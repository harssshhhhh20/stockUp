import { useMemo, useState } from "react";
import { Keyboard, RefreshControl, TextInput, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { BharosaSheet } from "../../components/BharosaSheet";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import type { ShopPinOrigin } from "../../components/NearbyMap.shared";
import { MapShopDetails } from "../../components/MapShopDetails";
import { ShopRangePicker } from "../../components/ShopRangePicker";
import { Text } from "../../components/Text";
import { useToast } from "../../components/Toast";
import { BharosaApi } from "../../api/endpoints";
import type { BharosaResponse } from "../../api/types";
import { useNearbyShops } from "../../lib/shopDiscovery";
import { shopRangeLabel } from "../../lib/shopRange";
import { useShoppingArea } from "../../state/ShoppingArea";
import { contentWidth } from "../../theme/layoutStyles";
import { animateLayout, useMotionEnabled } from "../../theme/motion";
import { color, spacing } from "../../theme/tokens";
import { ContentSkeleton } from "../../components/ContentSkeleton";
import { CustomerIcon, PickupSelector } from "../../components/CustomerUI";
import { defaultShopFilters, filterShops, FilterButton, ShopFilterSheet } from "../../components/DiscoveryFilters";
import { NearbyShopRow } from "../../components/NearbyShopRow";
import { FadeIn } from "../../components/Motion";

export function ShopsScreen() {
  const nav = useNavigation<any>();
  const toast = useToast();
  const { rangeMeters, setRangeMeters, open, requestDevice } = useShoppingArea();
  const { shops, searchArea, reload, loading, failed } = useNearbyShops(rangeMeters);
  const [filters, setFilters] = useState(defaultShopFilters);
  const [selection, setSelection] = useState<{ id: string; origin: ShopPinOrigin }>();
  const [scoreDetails, setScoreDetails] = useState<BharosaResponse | null>(null);
  const [locating, setLocating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const motion = useMotionEnabled();

  const visibleShops = useMemo(() => filterShops(shops, filters), [shops, filters]);
  const selectedShop = shops.find(shop => shop.storeId === selection?.id);
  const hasFilters = !!filters.query.trim() || filters.availability !== "all";
  const filterCount = Number(!!filters.query.trim()) + Number(filters.availability !== "all") + Number(filters.sort !== "recommended");

  async function locate() {
    setLocating(true);
    try {
      if (!await requestDevice()) toast("Location is unavailable. Choose a pickup area instead.", "urgent");
    } catch {
      toast("Location is unavailable. Choose a pickup area instead.", "urgent");
    } finally {
      setLocating(false);
    }
  }

  async function showScore(id: string) {
    Keyboard.dismiss();
    try { setScoreDetails(await BharosaApi.forStore(id)); }
    catch { toast("Couldn’t load the Bharosa details. Try again.", "urgent"); }
  }

  return (
    <View style={styles.screen}>
      <AppBar title="Nearby shops" subtitle="Find and reserve from local stores" plain />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[contentWidth.column, styles.content]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => {
          setRefreshing(true);
          try { await reload(); } finally { setRefreshing(false); }
        }} />}>
        <PickupSelector />
        <View style={styles.range}>
          <View style={styles.resultsHeader}>
            <Text variant="bodySm" weight="bold" style={styles.resultsTitle}>Pickup radius</Text>
            <Text variant="bodySm" weight="semibold" color={color.brand[600]}>{rangeMeters == null ? null : shopRangeLabel(rangeMeters)}</Text>
          </View>
          <ShopRangePicker meters={rangeMeters} onChange={setRangeMeters} showCustomValue={false} />
        </View>
        <View style={styles.search}>
          <CustomerIcon name="search" />
          <TextInput accessibilityLabel="Search nearby shops" placeholder="Search shops" placeholderTextColor={color.neutral.inkMuted}
            value={filters.query} onChangeText={query => setFilters(previous => ({ ...previous, query }))}
            style={styles.searchInput} autoCorrect={false} returnKeyType="search" />
        </View>
        <View style={styles.resultsHeader}>
          <Text variant="h3" accessibilityLiveRegion="polite" style={styles.resultsTitle}>
            {searchArea ? visibleShops.length === 1 ? "1 shop" : `${visibleShops.length} shops` : "Shop results"}
          </Text>
          <FilterButton count={filterCount} onPress={() => { Keyboard.dismiss(); setFiltersOpen(true); }} />
        </View>
        {!loading && !searchArea && <EmptyState title="Choose where to look for shops"
          action={<Button label="Use current location" variant="secondary" loading={locating} onPress={locate} />} />}
        {failed && <EmptyState title="Couldn’t load shops."
          action={<Button label="Retry" variant="secondary" onPress={reload} />} />}
        {loading && !refreshing && !visibleShops.length && <ContentSkeleton label="Loading shops" height={112} lines={3} />}
        {!!searchArea && !loading && !failed && !visibleShops.length && (
          <EmptyState title={hasFilters ? "No shops match these filters" : "No shops in this range"}
            body={hasFilters ? "Try another name or change availability." : "Try a wider range or change your pickup area."}
            action={<Button variant="secondary" label={hasFilters ? "Clear search filters" : "Change pickup area"}
              onPress={hasFilters ? () => setFilters(defaultShopFilters) : open} />} />
        )}
        {visibleShops.map((shop, index) => (
          <FadeIn key={shop.storeId} index={index} duration={250}>
            <NearbyShopRow shop={shop} onOpen={origin => { Keyboard.dismiss(); setSelection({ id: shop.storeId, origin }); }}
              onScore={() => showScore(shop.storeId)} />
          </FadeIn>
        ))}
      </ScrollView>
      {filtersOpen && <ShopFilterSheet value={filters} onClose={() => setFiltersOpen(false)}
        onChange={(value) => { animateLayout(motion); setFilters(value); }} />}
      {selectedShop && <MapShopDetails key={selectedShop.storeId} shop={selectedShop} origin={selection?.origin} onClose={() => setSelection(undefined)}
        onBuildBasket={() => {
          setSelection(undefined);
          nav.navigate("CreateBasket", { category: "GROCERY", storeIds: [selectedShop.storeId],
            targetShop: { id: selectedShop.storeId, name: selectedShop.name } });
        }} />}
      <BharosaSheet visible={!!scoreDetails} data={scoreDetails} onClose={() => setScoreDetails(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.xxl, gap: spacing.sm },
  search: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.xs,
    paddingHorizontal: spacing.sm, backgroundColor: color.brand[100], borderRadius: 12 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 16, color: color.neutral.ink },
  range: { gap: spacing.xs },
  resultsHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xs },
  resultsTitle: { flex: 1, color: color.neutral.ink },
});
