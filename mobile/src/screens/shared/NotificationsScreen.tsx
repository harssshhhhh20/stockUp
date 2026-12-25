import { StockUpBasketLoader } from "../../components/StockUpBasketLoader";
import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useAuth } from "../../state/AuthContext";
import { notificationTarget } from "../../navigation/notificationTarget";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { NotificationApi } from "../../api/endpoints";
import { AppNotification } from "../../api/types";
import { notificationTone } from "../../theme/statusMap";
import { color, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

const PAGE_SIZE = 20;

export function NotificationsScreen() {
  const [rows, setRows] = useState<AppNotification[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await NotificationApi.list(0, PAGE_SIZE);
      setRows(result.content);
      setFailed(false);
      setPage(0);
      setHasMore(result.totalPages > 1);
    } catch {
      setFailed(true);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const result = await NotificationApi.list(next, PAGE_SIZE);
      setRows((prev) => [...(prev ?? []), ...result.content]);
      setPage(next);
      setHasMore(next + 1 < result.totalPages);
    } catch {
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const nav = useNavigation<any>();
  const { mode } = useAuth();
  async function markRead(n: AppNotification) {
    const target = notificationTarget(n.type,n.referenceId ?? "",mode==="merchant");
    if (target) nav.navigate(target.name,target.params);
    if (n.read) return;
    setRows((prev) =>
      prev ? prev.map((r) => (r.id === n.id ? { ...r, read: true } : r)) : prev
    );
    try {
      await NotificationApi.markRead(n.id);
    } catch {
      load();
    }
  }

  return (
    <View style={styles.flex}>
      <AppBar title="Updates" subtitle={mode === "merchant" ? "Requests and pickups" : "Shop replies and pickups"}
        onBack={mode === "merchant" ? undefined : () => nav.navigate("Home")} />
      <ScrollView
        contentContainerStyle={[styles.content, contentWidth.column]}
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
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          const nearBottom =
            layoutMeasurement.height + contentOffset.y >= contentSize.height - 240;
          if (nearBottom) loadMore();
        }}
        scrollEventThrottle={200}
      >
        {failed && <EmptyState title="Couldn’t refresh updates" action={<Button label="Retry" variant="secondary" onPress={load} />} />}
        {rows === null ? (failed ? null : <StockUpBasketLoader size="section" label="Loading updates" />) : rows.length === 0 && !failed ? (
          <EmptyState
            title="All quiet"
            body="Updates about your lists, offers and pickups will land here."
          />
        ) : (
          rows.map((n) => {
            const tone = color.status[notificationTone(n.type)];
            return (
              <Card key={n.id} onPress={() => markRead(n)} style={styles.row}>
                <View style={styles.body}>
                  <View style={styles.titleRow}>
                    <Text variant="h3" style={styles.title}>
                      {n.title}
                    </Text>
                    {!n.read && <Text variant="caption" color={tone.strong}>New</Text>}
                  </View>
                  <Text variant="bodySm" color={color.neutral.inkMuted}>
                    {n.message}
                  </Text>
                  <Text variant="caption" color={color.neutral.inkFaint}>
                    {relativeTime(n.createdAt)}
                  </Text>
                </View>
              </Card>
            );
          })
        )}

        {loadingMore ? (
          <StockUpBasketLoader size="inline" label="Loading more updates" style={styles.moreLoader} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.xs,
    paddingBottom: spacing.xxxl,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "flex-start",
  },
  body: { flex: 1, gap: 3 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  title: { flex: 1 },
  moreLoader: { marginVertical: spacing.md },
});
