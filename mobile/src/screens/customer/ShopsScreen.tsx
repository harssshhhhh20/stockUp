import React, { useMemo, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBar } from "../../components/AppBar";
import { BharosaBadge } from "../../components/BharosaBadge";
import { BharosaSheet } from "../../components/BharosaSheet";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { EmptyState, ListSkeleton } from "../../components/EmptyState";
import { MapShopDetails } from "../../components/MapShopDetails";
import { ReputationBanner } from "../../components/ReputationBanner";
import { ShopRangePicker } from "../../components/ShopRangePicker";
import { Text } from "../../components/Text";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { BharosaApi } from "../../api/endpoints";
import type { BharosaResponse } from "../../api/types";
import { formatShopDistance } from "../../lib/placeAddress";
import { matchShopNames, useNearbyShops } from "../../lib/shopDiscovery";
import { useShoppingArea } from "../../state/ShoppingArea";
import { contentWidth } from "../../theme/layoutStyles";
import { useMotionEnabled } from "../../theme/motion";
import { color, frost, radius, spacing } from "../../theme/tokens";

const availabilityOptions = [
  { value: "all", label: "All shops" },
  { value: "accepting", label: "Accepting requests" },
  { value: "paused", label: "Paused" },
] as const;
const sortOptions = [
  { value: "recommended", label: "Recommended" },
  { value: "distance", label: "Nearest" },
  { value: "score", label: "Highest Bharosa" },
] as const;

export function ShopsScreen() {
  const nav = useNavigation<any>();
  const toast = useToast();
  const { coords, rangeMeters, setRangeMeters, open, requestDevice } = useShoppingArea();
  const { shops, searchArea, reload, loading, failed } = useNearbyShops(rangeMeters);
  const [query, setQuery] = useState("");
  const [availability, setAvailability] = useState<typeof availabilityOptions[number]["value"]>("all");
  const [sort, setSort] = useState<typeof sortOptions[number]["value"]>("recommended");
  const [selectedId, setSelectedId] = useState<string>();
  const [scoreDetails, setScoreDetails] = useState<BharosaResponse | null>(null);
  const [locating, setLocating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const motion = useMotionEnabled();
  const insets = useSafeAreaInsets();

  const visibleShops = useMemo(() => {
    const matches = matchShopNames(shops, query).filter(shop => availability === "all"
      || (availability === "paused" ? shop.acceptingRequests === false : shop.acceptingRequests !== false));
    if (sort === "distance") return matches.sort((a, b) => a.distanceKm - b.distanceKm);
    if (sort === "score") return matches.sort((a, b) => b.bharosa - a.bharosa);
    return matches;
  }, [shops, query, availability, sort]);
  const selectedShop = visibleShops.find(shop => shop.storeId === selectedId);
  const hasFilters = !!query.trim() || availability !== "all";
  const activeFilterCount = Number(!!query.trim()) + Number(availability !== "all") + Number(sort !== "recommended");

  function clearFilters() {
    Keyboard.dismiss();
    setQuery("");
    setAvailability("all");
    setSort("recommended");
  }

  function closeFilters() {
    Keyboard.dismiss();
    setFiltersOpen(false);
  }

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
    try {
      setScoreDetails(await BharosaApi.forStore(id));
    } catch {
      toast("Couldn’t load the Bharosa details. Try again.", "urgent");
    }
  }

  return (
    <View style={styles.screen}>
      <AppBar title="Shops" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[contentWidth.column, styles.content]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => {
          setRefreshing(true);
          try { await reload(); } finally { setRefreshing(false); }
        }} />}>
        <Card>
          <Text variant="h2" accessibilityRole="header">Search range</Text>
          <Text variant="bodySm" color={color.neutral.inkMuted}>
            {coords ? "From your pickup area" : searchArea ? "From your current location" : "Choose where to look for shops"}
          </Text>
          <ShopRangePicker meters={rangeMeters} onChange={setRangeMeters} />
        </Card>

        <Pressable accessibilityRole="button" accessibilityState={{ expanded: filtersOpen }}
          aria-expanded={filtersOpen}
          accessibilityLabel={activeFilterCount ? `Filters, ${activeFilterCount} active` : "Filters"}
          onPress={() => { Keyboard.dismiss(); setFiltersOpen(true); }}
          style={({ pressed }) => [
            styles.filterToggle,
            (filtersOpen || activeFilterCount > 0) && styles.filterToggleActive,
            pressed && styles.pressed,
          ]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" aria-hidden>
            <Path d="M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 4v4m5 2v4m-7 2v4"
              stroke={color.brand[600]} strokeWidth={1.8} strokeLinecap="round" />
          </Svg>
          <Text variant="body" weight="bold">Filters</Text>
          {activeFilterCount > 0 && <View style={styles.filterCount}>
            <Text variant="bodySm" weight="bold">{activeFilterCount}</Text>
          </View>}
        </Pressable>

        {!loading && !searchArea && <Card>
          <Text variant="h2">Choose your pickup area</Text>
          <Button label="Choose pickup area" variant="secondary" onPress={open} />
          <Button label="Use current location" variant="ghost" loading={locating} onPress={locate} />
        </Card>}
        {failed && <Card>
          <Text color={color.status.urgent.strong}>Couldn’t load shops.</Text>
          <Button label="Retry" variant="secondary" onPress={reload} />
        </Card>}
        {loading && <ListSkeleton label="Loading shops" />}
        {!!searchArea && !loading && !failed && (
          <Text variant="bodySm" accessibilityLiveRegion="polite" color={color.neutral.inkMuted}>
            {visibleShops.length === 1 ? "1 shop" : `${visibleShops.length} shops`}
          </Text>
        )}
        {!!searchArea && !loading && !failed && !visibleShops.length && (
          <>
            <EmptyState title={hasFilters ? "No shops match these filters" : "No shops in this range"}
              body={hasFilters ? "Try another name or change availability." : "Try a wider range or change your pickup area."} />
            <Button variant="secondary" label={hasFilters ? "Clear search filters" : "Change pickup area"}
              onPress={hasFilters ? clearFilters : open} />
          </>
        )}
        {visibleShops.map(shop => (
          <Card key={shop.storeId}>
            <Pressable accessibilityRole="button" accessibilityLabel={`View ${shop.name}`}
              onPress={() => { Keyboard.dismiss(); setSelectedId(shop.storeId); }} style={styles.shopAction}>
              <View style={styles.shopName}>
                <Text variant="h3">{shop.name}</Text>
                <Text variant="bodySm" color={color.neutral.inkMuted}>
                  {formatShopDistance(shop.distanceKm)}{shop.acceptingRequests === false ? " · Requests paused" : ""}
                </Text>
              </View>
              <Text variant="bodySm" weight="bold" color={color.brand[600]}>Details</Text>
            </Pressable>
            {!!shop.knownFor && <Text variant="bodySm">{shop.knownFor}</Text>}
            {!!shop.tags?.length && <ReputationBanner tags={shop.tags} />}
            <View style={styles.options}>
              <BharosaBadge score={shop.bharosa} band={shop.band} onPress={() => showScore(shop.storeId)} />
              {shop.reviewCount > 0 && shop.averageStars != null && (
                <Text variant="bodySm">{shop.averageStars}/5 · {shop.reviewCount} {shop.reviewCount === 1 ? "review" : "reviews"}</Text>
              )}
            </View>
          </Card>
        ))}
      </ScrollView>
      <Modal visible={filtersOpen} transparent animationType={motion ? "slide" : "none"} onRequestClose={closeFilters}>
        <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.overlay}>
          <Pressable testID="shop-filters-backdrop" style={styles.scrim} onPress={closeFilters}
            accessible={false} focusable={false} />
          <View accessibilityViewIsModal testID="shop-filters-sheet"
            style={[styles.sheet, { marginTop: insets.top + spacing.sm, marginBottom: insets.bottom + spacing.sm }]}>
            <View style={styles.sheetHeader}>
              <Text variant="h2" accessibilityRole="header" style={styles.sheetTitle}>Filters</Text>
              <Button label="Done" variant="primary" fullWidth={false} onPress={closeFilters} />
            </View>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.filterPanel}
              keyboardShouldPersistTaps="handled">
              <TextField label="Shop name" placeholder="Search shops by name" value={query} onChangeText={setQuery}
                returnKeyType="search" autoCorrect={false} onSubmitEditing={Keyboard.dismiss} />
              <FilterOptions label="Availability" options={availabilityOptions} selected={availability} onSelect={setAvailability} />
              <FilterOptions label="Sort by" options={sortOptions} selected={sort} onSelect={setSort} />
              {activeFilterCount > 0 && (
                <Button label="Clear filters" variant="ghost" fullWidth={false} style={styles.clearFilters} onPress={clearFilters} />
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {selectedShop && <MapShopDetails shop={selectedShop} onClose={() => setSelectedId(undefined)}
        onBuildBasket={() => {
          setSelectedId(undefined);
          nav.navigate("CreateBasket", { category: "GROCERY", rangeMeters, storeIds: [selectedShop.storeId],
            targetShop: { id: selectedShop.storeId, name: selectedShop.name } });
        }} />}
      <BharosaSheet visible={!!scoreDetails} data={scoreDetails} onClose={() => setScoreDetails(null)} />
    </View>
  );
}

function FilterOptions<T extends string>({ label, options, selected, onSelect }: {
  label: string;
  options: readonly { label: string; value: T }[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  return (
    <View style={styles.filter}>
      <Text variant="bodySm" weight="semibold" color={color.neutral.inkMuted}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.options}>
        {options.map(option => (
          <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: selected === option.value }}
            aria-checked={selected === option.value}
            onPress={() => { Keyboard.dismiss(); onSelect(option.value); }}
            style={[styles.option, selected === option.value && styles.selected]}>
            <Text variant="bodySm" weight="semibold">{option.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.sm },
  filterToggle: {
    alignSelf: "flex-start", minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.xs,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill,
    borderWidth: 1, borderColor: color.neutral.border, backgroundColor: frost.header,
  },
  filterToggleActive: { backgroundColor: color.brand[100] },
  filterCount: {
    minWidth: 26, minHeight: 26, alignItems: "center", justifyContent: "center",
    paddingHorizontal: spacing.xxs, borderRadius: radius.pill, backgroundColor: color.neutral.surface,
  },
  pressed: { opacity: 0.75 },
  overlay: { flex: 1, alignItems: "center", justifyContent: "flex-end", paddingHorizontal: spacing.sm },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: frost.scrim },
  sheet: {
    width: "100%", maxWidth: 420, flexShrink: 1, overflow: "hidden",
    backgroundColor: color.neutral.surface, borderRadius: radius.lg,
  },
  sheetHeader: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
    borderBottomWidth: 1, borderColor: color.neutral.border,
  },
  sheetTitle: { flex: 1 },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  filterPanel: { padding: spacing.md, gap: spacing.sm },
  clearFilters: { alignSelf: "flex-start", paddingHorizontal: 0 },
  filter: { gap: spacing.xxs },
  options: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.xs },
  option: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs, paddingVertical: 6,
    borderWidth: 1, borderColor: color.neutral.border, borderRadius: radius.sm },
  selected: { backgroundColor: color.brand[100], borderColor: color.brand[500] },
  shopAction: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.xs },
  shopName: { flex: 1, minWidth: 0 },
});
