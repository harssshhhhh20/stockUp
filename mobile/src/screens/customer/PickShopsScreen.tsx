import { StockUpBasketLoader } from "../../components/StockUpBasketLoader";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { BharosaBadge } from "../../components/BharosaBadge";
import { ReputationBanner } from "../../components/ReputationBanner";
import { BasketCategory } from "../../api/types";
import { useShoppingArea } from "../../state/ShoppingArea";
import { formatShopDistance } from "../../lib/placeAddress";
import { color, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { isShopRangeMeters } from "../../lib/shopRange";
import { useNearbyShops } from "../../lib/shopDiscovery";

/**
 * Choose specific shops instead of broadcasting to everyone nearby.
 *
 * The order here is the ranking blend, not raw distance — so the shops a
 * shopper sees first are the ones most likely to actually come through, which
 * is the whole point of computing Bharosa in the first place.
 */
export function PickShopsScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { selected: initial = [], editingBasket = false, rangeMeters: override } = (route.params ?? {}) as {
    editingBasket?: boolean;
    rangeMeters?: number;
    selected?: string[];
  };
  const category: BasketCategory = "GROCERY";

  const { coords, open, rangeMeters: preference } = useShoppingArea();
  const basketRange = isShopRangeMeters(override) ? override : undefined;
  const rangeMeters = basketRange ?? preference;
  const { shops, loading, failed: loadFailed, reload: load } = useNearbyShops(coords ? rangeMeters : null);
  const stores = useMemo(() => shops.filter(shop => shop.acceptingRequests !== false), [shops]);
  const [selected, setSelected] = useState<string[]>(initial);
  const ready = !!coords && rangeMeters != null && !loading && !loadFailed;

  useEffect(() => {
    if (ready) setSelected(previous => previous.filter(id => stores.some(store => store.storeId === id)));
  }, [ready, stores]);

  function toggle(storeId: string) {
    setSelected((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]
    );
  }

  return (
    <View style={styles.flex}>
      <AppBar
        title="Choose shops"
        subtitle="Ranked by how reliably they deliver"
        onBack={() => nav.goBack()}
      />
      <ScrollView
        contentContainerStyle={[styles.content, contentWidth.column]}
        showsVerticalScrollIndicator={false}
      >
        {!coords ? (
          <Card style={styles.locationCard}>
            <Text variant="h3">We need your location</Text>
            <Text variant="bodySm" color={color.neutral.inkMuted}>
              To show shops near you and how far each one is.
            </Text>
            <Button label="Choose location" variant="secondary" onPress={open} />
          </Card>
        ) : loadFailed ? (
          <EmptyState title="Couldn’t load nearby shops" action={<Button label="Retry" onPress={load} />} />
        ) : !ready ? (
          <StockUpBasketLoader size="section" label="Finding shops" style={styles.loader} />
        ) : stores.length === 0 ? (
          <EmptyState
            title="No shops nearby yet"
            body="StockUp works best once a few shops in your area have joined."
          />
        ) : (
          stores.map((s) => {
            const on = selected.includes(s.storeId);
            return (
              <Card
                key={s.storeId}
                onPress={() => toggle(s.storeId)}
                selected={on}
                style={on ? styles.picked : undefined}
              >
                {s.tags?.length ? <ReputationBanner tags={s.tags} /> : null}

                <View style={styles.rowBetween}>
                  <Text variant="h3" style={styles.name}>
                    {s.name}
                  </Text>
                  <View style={[styles.check, on && styles.checkOn]}>
                    {on ? <Text style={styles.tick}>✓</Text> : null}
                  </View>
                </View>

                <Text variant="bodySm" color={color.neutral.inkMuted}>
                  {s.businessType.replace("_", " ").toLowerCase()} · {formatShopDistance(s.distanceKm)}
                </Text>

                <BharosaBadge score={s.bharosa} band={s.band} />
              </Card>
            );
          })
        )}
      </ScrollView>

      {ready && stores.length > 0 ? (
        <View style={styles.footer}>
          <Button
            variant="basket"
            label={selected.length === 0 ? "Pick at least one shop" : `Ask ${selected.length} ${selected.length === 1 ? "shop" : "shops"}`}
            disabled={selected.length === 0}
            onPress={() => {
              const params = { storeIds: selected, category, rangeMeters: basketRange };
              if (editingBasket) nav.popTo("CreateBasket", params);
              else nav.navigate("CreateBasket", params);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: spacing.lg,
    paddingTop: 0,
    gap: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  name: { flex: 1 },
  picked: {
    borderColor: color.brand[500],
    borderWidth: 1.5,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: color.neutral.border,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: {
    backgroundColor: color.brand[500],
    borderColor: color.brand[500],
  },
  tick: { color: "#fff", fontSize: 13, fontWeight: "700" },
  locationCard: {
    borderColor: color.status.attention.base,
    borderWidth: 1.5,
    gap: spacing.xs,
  },
  footer: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: color.neutral.border,
    backgroundColor: color.neutral.background,
  },
  loader: { marginTop: spacing.xxl },
});
