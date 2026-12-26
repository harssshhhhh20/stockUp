import { StockUpBasketLoader } from "../../components/StockUpBasketLoader";
import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { EmptyState } from "../../components/EmptyState";
import { ReservationApi } from "../../api/endpoints";
import { Reservation, ReservationStatus } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import { color, frost, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { ContentSkeleton } from "../../components/ContentSkeleton";
import { SegmentedRail } from "../../components/SegmentedRail";
import { FadeIn } from "../../components/Motion";
import { DiscoverySkeleton } from "../../components/CustomerUI";
import { OrderListReceipt } from "../../components/OrderListReceipt";
import { useReceiptOverlay } from "../../components/ReceiptOverlay";

const PAGE_SIZE = 20;

/** `null` is "All" — no status parameter is sent at all. */
type Filter = ReservationStatus | null;

const FILTERS: { key: Filter; label: string }[] = [
  { key: null, label: "All" },
  { key: "ACTIVE", label: "Active" },
  { key: "PENDING_NOTIFICATION", label: "Confirming" },
  { key: "COMPLETED", label: "Done" },
  { key: "EXPIRED", label: "Expired" },
];

export function ReservationsScreen() {
  const nav = useNavigation<any>();
  const receipt = useReceiptOverlay();
  const orderRows = React.useRef(new Map<string, React.ComponentRef<typeof View>>());
  const { mode } = useAuth();
  const isMerchant = mode === "merchant";
  const [filter, setFilter] = useState<Filter>(isMerchant ? "ACTIVE" : null);
  const [rows, setRows] = useState<Reservation[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const generation = React.useRef(0);
  const [loadError, setLoadError] = useState(false);
  const load = useCallback(async (status: Filter) => {
    const id = ++generation.current;
    setLoadError(false);
    setHasMore(false);
    setLoadingMore(false);
    try {
      const result = await ReservationApi.list(status, 0, PAGE_SIZE);
      if (generation.current !== id) return;
      setRows(result.content);
      setTotal(result.totalElements);
      setPage(0);
      setHasMore(result.totalPages > 1);
    } catch {
      if (generation.current !== id) return;
      setLoadError(true);
      setHasMore(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const id = generation.current;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const result = await ReservationApi.list(filter, next, PAGE_SIZE);
      if (id !== generation.current) return;
      setRows((prev) => [...(prev ?? []), ...result.content]);
      setPage(next);
      setHasMore(next + 1 < result.totalPages);
    } catch {
      if (generation.current === id) setLoadError(true);
    } finally {
      if (generation.current === id) setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, filter]);

  useFocusEffect(
    useCallback(() => {
      load(filter);
    }, [load, filter])
  );

  const changeFilter = (next: Filter) => {
    if (filter === next) return;
    generation.current++;
    setHasMore(false);
    setFilter(next);
    setRows(null);
  };

  return (
    <View style={styles.flex}>
      <AppBar
        dark={isMerchant}
        title={isMerchant ? "Pickups" : "Your orders"}
        plain={!isMerchant}
        subtitle={isMerchant ? "Verify and manage collections" : "Things you've reserved"}
      />

      <View style={contentWidth.column}>
      {isMerchant ? <SegmentedRail<Filter> label="Pickup status" selected={filter} onChange={changeFilter}
        options={[FILTERS[1], { key: "COMPLETED", label: "Completed" }, FILTERS[0], FILTERS[2], FILTERS[4]]} />
      : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable
              key={f.key ?? "all"}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => changeFilter(f.key)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text
                variant="bodySm"
                weight="semibold"
                color={active ? color.neutral.onBrand : color.neutral.inkMuted}
              >
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>}
      </View>

      <ScrollView
        scrollEnabled={!receipt.openNow}
        contentContainerStyle={[styles.content, contentWidth.column]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load(filter);
              setRefreshing(false);
            }}
          />
        }
        showsVerticalScrollIndicator={false}
        onScroll={({ nativeEvent }) => {
          if (receipt.openNow) return;
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          const nearBottom =
            layoutMeasurement.height + contentOffset.y >= contentSize.height - 240;
          if (nearBottom) loadMore();
        }}
        scrollEventThrottle={200}
      >
        {isMerchant && rows && <Text variant="h2" accessibilityRole="header">
          {total} {total === 1 ? "pickup" : "pickups"}
        </Text>}
        {loadError && <Card><Text>Couldn’t load orders.</Text><Button label="Retry" onPress={() => load(filter)} /></Card>}
        {rows === null ? (loadError ? null :
          isMerchant ? <ContentSkeleton label="Loading pickups" height={104} lines={3} /> : <DiscoverySkeleton label="Loading orders" />
        ) : rows.length === 0 && !loadError ? (
          <EmptyState
            title={isMerchant ? "No pickups in this view" : "No orders in this view"}
            body={
              isMerchant
                ? "Orders customers reserve at your shop will show up here."
                : "When you reserve something from a shop, it'll appear here."
            }
          />
        ) : (
          rows.map((r) => {
            return (
              <View
                key={r.id}
                collapsable={false}
                ref={(node) => {
                  if (node) orderRows.current.set(r.id, node);
                  else orderRows.current.delete(r.id);
                }}
              >
              <FadeIn duration={220}><OrderListReceipt order={r} merchant={isMerchant}
                onPress={() => {
                  if (!isMerchant) {
                    if (r.status === "ACTIVE" || r.status === "PENDING_NOTIFICATION") {
                      nav.navigate("ReservationDetail", { reservationId: r.id, initialReservation: r });
                      return;
                    }
                    if (r.status !== "COMPLETED") {
                      nav.navigate("OrderDetail", { reservationId: r.id });
                      return;
                    }
                    const completed = rows.filter(item => item.status === "COMPLETED");
                    let next = page + 1;
                    let more = hasMore;
                    const nextCompletedPage = async () => {
                      while (more) {
                        const result = await ReservationApi.list(filter, next, PAGE_SIZE);
                        next++;
                        more = next < result.totalPages;
                        const matches = result.content.filter(item => item.status === "COMPLETED");
                        if (matches.length) return matches;
                      }
                      return [];
                    };
                    const open = (origin?: { x: number; y: number; width: number; height: number }) =>
                      receipt.open({
                        rows: completed, index: completed.findIndex(item => item.id === r.id), origin,
                        total: filter === "COMPLETED" ? total : undefined,
                        nextPage: hasMore ? nextCompletedPage : undefined,
                        onRate: (order) => nav.navigate("RateOrder", { reservationId: order.reservationId, storeName: order.storeName }),
                      });
                    const anchor = orderRows.current.get(r.id);
                    if (!anchor) { open(); return; }
                    let opened = false;
                    const openOnce = (origin?: { x: number; y: number; width: number; height: number }) => {
                      if (opened || !nav.isFocused()) return;
                      opened = true;
                      open(origin);
                    };
                    const fallback = setTimeout(openOnce, 90);
                    anchor.measureInWindow((x, y, width, height) => {
                      clearTimeout(fallback);
                      openOnce(width > 0 && height > 0 ? { x, y, width, height } : undefined);
                    });
                    return;
                  }
                  const settled =
                    r.status === "COMPLETED" ||
                    r.status === "EXPIRED" ||
                    r.status === "CUSTOMER_CANCELLED" ||
                    r.status === "MERCHANT_CANCELLED";
                  if (settled) {
                    nav.navigate("OrderDetail", { reservationId: r.id });
                  } else {
                    nav.navigate(
                      "MerchantReservationDetail",
                      { reservationId: r.id }
                    );
                  }
                }} />
              </FadeIn></View>
            );
          })
        )}

        {loadingMore ? (
          <StockUpBasketLoader size="inline" label="Loading more orders" style={styles.moreLoader} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  filters: {
    flexDirection: "row",
    paddingHorizontal: spacing.lg,
    gap: spacing.xxs,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  chip: {
    flexShrink: 0,
    paddingHorizontal: spacing.xs + 1,
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: color.neutral.border,
    backgroundColor: frost.header,
    alignItems: "center",
    justifyContent: "center",
  },
  chipActive: {
    backgroundColor: color.brand[500],
    borderColor: color.brand[500],
  },
  content: {
    padding: spacing.lg,
    paddingTop: spacing.xs,
    gap: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  moreLoader: { marginVertical: spacing.md },
});
