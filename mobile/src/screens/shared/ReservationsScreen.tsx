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
import { MerchantEmpty, MerchantFilters, MerchantSurface } from "../../components/MerchantSurface";
import { MerchantCardSkeleton, MerchantPickupCard } from "../../components/MerchantFeedCards";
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

const pickupFilters: { key: Filter; label: string }[] = [
  { key: "ACTIVE", label: "Active" }, { key: "COMPLETED", label: "Completed" },
  { key: null, label: "All" }, { key: "PENDING_NOTIFICATION", label: "Confirmed" },
];
const pickupEmpty = {
  ACTIVE: ["No active pickups", "Customer reservations awaiting collection will appear here."],
  COMPLETED: ["No completed pickups", "Collected reservations will appear here."],
  PENDING_NOTIFICATION: ["No confirmed pickups", "Confirmed reservations will appear here."],
  all: ["No pickups yet", "Customer reservations at your shop will appear here."],
};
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
  const pendingPage = React.useRef(false);
  const [loadError, setLoadError] = useState(false);
  const load = useCallback(async (status: Filter) => {
    const id = ++generation.current;
    pendingPage.current = false;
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
    if (pendingPage.current || !hasMore || loadError) return;
    pendingPage.current = true;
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
      if (generation.current === id) { pendingPage.current = false; setLoadingMore(false); }
    }
  }, [hasMore, loadError, page, filter]);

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

  const [emptyTitle, emptyDetail] = pickupEmpty[filter === "ACTIVE" || filter === "COMPLETED" || filter === "PENDING_NOTIFICATION" ? filter : "all"];
  const content = <>
      <View style={contentWidth.column}>
      {isMerchant ? <View style={styles.pickupFilters}><MerchantFilters<Filter> label="Pickup status" selected={filter} onChange={changeFilter} options={pickupFilters} /></View>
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
        {isMerchant && rows && rows.length > 0 && <Text variant="h2" accessibilityRole="header">
          {total} {total === 1 ? "pickup" : "pickups"}
        </Text>}
        {loadError && <Card><Text>{isMerchant ? "Couldn’t load pickups." : "Couldn’t load orders."}</Text><Button label="Retry" onPress={() => load(filter)} /></Card>}
        {rows === null ? (loadError ? null :
          isMerchant ? <MerchantCardSkeleton label="Loading pickups" /> : <DiscoverySkeleton label="Loading orders" />
        ) : rows.length === 0 && !loadError ? (
          isMerchant ? <MerchantEmpty icon="Requests" title={emptyTitle} detail={emptyDetail} /> :
            <EmptyState title="No orders in this view" body="When you reserve something from a shop, it'll appear here." />
        ) : (
          rows.map((r, index) => {
            if (isMerchant) return <FadeIn key={r.id} index={index} duration={220}>
              <MerchantPickupCard pickup={r} onPress={() => nav.navigate("MerchantReservationDetail", { reservationId: r.id })} />
            </FadeIn>;
            return (
              <View
                key={r.id}
                collapsable={false}
                ref={(node) => {
                  if (node) orderRows.current.set(r.id, node);
                  else orderRows.current.delete(r.id);
                }}
              >
              <FadeIn duration={220}><OrderListReceipt order={r} merchant={false}
                onPress={() => {
                    if (r.status === "ACTIVE" || r.status === "PENDING_NOTIFICATION") {
                      nav.navigate("ReservationDetail", { reservationId: r.id, initialReservation: r });
                      return;
                    }
                    if (r.status !== "COMPLETED") {
                      nav.navigate("OrderDetail", { reservationId: r.id });
                      return;
                    }
                    const open = (origin?: { x: number; y: number; width: number; height: number }) =>
                      receipt.open({
                        reservation: r, origin,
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
                }} />
              </FadeIn></View>
            );
          })
        )}

        {loadingMore ? (
          <StockUpBasketLoader size="inline" label="Loading more orders" style={styles.moreLoader} />
        ) : null}
      </ScrollView>
    </>;
  return isMerchant ? <MerchantSurface title="Pickups" subtitle="Verify and manage order collections" icon="Requests">{content}</MerchantSurface> :
    <View style={styles.flex}><AppBar title="Your orders" plain subtitle="Things you've reserved" />{content}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pickupFilters: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  filters: {
    flexDirection: "row",
    paddingHorizontal: spacing.md,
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
    padding: spacing.md,
    paddingTop: spacing.xs,
    gap: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  moreLoader: { marginVertical: spacing.md },
});
