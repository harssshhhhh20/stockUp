import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { StatusPill } from "../../components/StatusPill";
import { EmptyState } from "../../components/EmptyState";
import { ReservationApi } from "../../api/endpoints";
import { Reservation, ReservationStatus } from "../../api/types";
import { reservationStatus } from "../../theme/statusMap";
import { useAuth } from "../../state/AuthContext";
import { color, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";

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
  const { mode } = useAuth();
  const [filter, setFilter] = useState<Filter>("ACTIVE");
  const [rows, setRows] = useState<Reservation[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(0);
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

  const isMerchant = mode === "merchant";

  return (
    <View style={styles.flex}>
      <AppBar
        title={isMerchant ? "Pickups" : "Your orders"}
        subtitle={isMerchant ? "Orders waiting for collection" : "Things you've reserved"}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={true}
        alwaysBounceHorizontal={false}
        directionalLockEnabled
        contentContainerStyle={styles.filters}
        style={styles.filterBar}
      >
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable
              key={f.key ?? "all"}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (active) return;
                generation.current++;
                setHasMore(false);
                setFilter(f.key);
                setRows(null);
              }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text
                variant="bodySm"
                weight="semibold"
                color={active ? "#fff" : color.neutral.inkMuted}
              >
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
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
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          const nearBottom =
            layoutMeasurement.height + contentOffset.y >= contentSize.height - 240;
          if (nearBottom) loadMore();
        }}
        scrollEventThrottle={200}
      >
        {loadError && <Card><Text>Couldn’t load orders.</Text><Button label="Retry" onPress={() => load(filter)} /></Card>}
        {rows === null ? (loadError ? null :
          <ActivityIndicator style={styles.loader} color={color.brand[500]} />
        ) : rows.length === 0 ? (
          <EmptyState
            emoji="🧾"
            title="Nothing here"
            body={
              isMerchant
                ? "Orders customers reserve at your shop will show up here."
                : "When you reserve something from a shop, it'll appear here."
            }
          />
        ) : (
          rows.map((r) => {
            const s = reservationStatus(r.status);
            return (
              <Card
                key={r.id}
                elevated
                onPress={() => {
                  // A settled order is history — show the timeline. A live one
                  // still needs its handover screen and collection code.
                  const settled =
                    r.status === "COMPLETED" ||
                    r.status === "EXPIRED" ||
                    r.status === "CUSTOMER_CANCELLED" ||
                    r.status === "MERCHANT_CANCELLED";
                  if (settled) {
                    nav.navigate("OrderDetail", { reservationId: r.id });
                  } else {
                    nav.navigate(
                      isMerchant ? "MerchantReservationDetail" : "ReservationDetail",
                      { reservationId: r.id }
                    );
                  }
                }}
              >
                <View style={styles.rowBetween}>
                  <StatusPill status={s.status} label={s.label} />
                  <Text variant="bodySm" color={color.neutral.inkFaint}>
                    {new Date(r.reservedAt).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                    })}
                  </Text>
                </View>
                <Text variant="bodySm" color={color.neutral.inkMuted}>
                  Reserved {new Date(r.reservedAt).toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </Text>

                {!isMerchant && r.status === "COMPLETED" ? (
                  <Text variant="bodySm" color={color.brand[600]} weight="semibold">
                    Tap to see the timeline or rate it →
                  </Text>
                ) : null}
              </Card>
            );
          })
        )}

        {loadingMore ? (
          <ActivityIndicator color={color.brand[500]} style={styles.moreLoader} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: color.neutral.background },
  filterBar: {
    ...contentWidth.column,
    flexGrow: 0,
    maxHeight: 58,
  },
  filters: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
    paddingBottom: spacing.sm,
  },
  chip: {
    flexShrink: 0,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.neutral.border,
    backgroundColor: color.neutral.surface,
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
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  loader: { marginTop: spacing.xxl },
  moreLoader: { marginVertical: spacing.md },
});
