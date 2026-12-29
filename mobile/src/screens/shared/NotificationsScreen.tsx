import { MerchantEmpty, MerchantFilters, MerchantSurface } from "../../components/MerchantSurface";
import { MerchantCardSkeleton, MerchantNotificationCard, merchantNotificationCategory } from "../../components/MerchantFeedCards";
import { ContentSkeleton } from "../../components/ContentSkeleton";
import { FadeIn } from "../../components/Motion";
import { TabIcon } from "../../components/TabIcon";
import { useCallback, useRef, useState } from "react";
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
import { color, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";

import { relativeTime } from "../../lib/relativeTime";

const PAGE_SIZE = 20;
const updateFilters = (["All", "Requests", "Pickups", "System"] as const).map(key => ({ key, label: key }));
type UpdateFilter = typeof updateFilters[number]["key"];

function dateGroup(time: string, now: Date) {
  const date = new Date(time).toDateString();
  if (date === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return date === yesterday.toDateString() ? "Yesterday" : "Earlier";
}

export function NotificationsScreen() {
  const generation = useRef(0);
  const pendingPage = useRef(false);
  const reads = useRef(new Set<string>());
  const reading = useRef(new Set<string>());
  const [filter, setFilter] = useState<UpdateFilter>("All");
  const [rows, setRows] = useState<AppNotification[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    const id = ++generation.current;
    pendingPage.current = false;
    setLoadingMore(false);
    try {
      const result = await NotificationApi.list(0, PAGE_SIZE);
      if (id !== generation.current) return;
      setRows(result.content.map(row => reads.current.has(row.id) ? { ...row, read: true } : row));
      setFailed(false);
      setPage(0);
      setHasMore(result.totalPages > 1);
    } catch {
      if (id === generation.current) setFailed(true);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (pendingPage.current || !hasMore) return;
    pendingPage.current = true;
    const id = generation.current;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const result = await NotificationApi.list(next, PAGE_SIZE);
      if (id !== generation.current) return;
      setRows((prev) => [...(prev ?? []), ...result.content.map(row => reads.current.has(row.id) ? { ...row, read: true } : row)]);
      setPage(next);
      setHasMore(next + 1 < result.totalPages);
    } catch {
      if (id === generation.current) setFailed(true);
    } finally {
      if (id === generation.current) { pendingPage.current = false; setLoadingMore(false); }
    }
  }, [hasMore, page]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const nav = useNavigation<any>();
  const { mode } = useAuth();
  async function markRead(n: AppNotification) {
    if (reading.current.has(n.id)) return;
    const target = notificationTarget(n.type,n.referenceId ?? "",mode==="merchant");
    if (target) nav.navigate(target.name,target.params);
    if (n.read) return;
    reading.current.add(n.id);
    try {
      const confirmed = await NotificationApi.markRead(n.id);
      reads.current.add(n.id);
      setRows(prev => prev?.map(row => row.id === n.id ? confirmed : row) ?? prev);
    } catch {
      void load();
    } finally {
      reading.current.delete(n.id);
    }
  }

  const merchant = mode === "merchant";
  const visible = merchant && filter !== "All" ? rows?.filter(row => merchantNotificationCategory(row.type) === filter) : rows;
  const now = new Date();
  const feed = <>
    {merchant && <View style={[contentWidth.column, styles.filters]}>
      <MerchantFilters label="Update category" options={updateFilters} selected={filter} onChange={setFilter} />
    </View>}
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
          if (nearBottom && (!merchant || filter === "All") && !failed) loadMore();
        }}
        scrollEventThrottle={200}
      >
        {failed && <EmptyState title="Couldn’t refresh updates" action={<Button label="Retry" variant="secondary" onPress={load} />} />}
        {rows === null ? (failed ? null : merchant ? <MerchantCardSkeleton label="Loading updates" /> : <ContentSkeleton label="Loading updates" height={82} lines={3} />) : visible?.length === 0 && !failed && (!merchant || !hasMore) ? (
          merchant ? <MerchantEmpty icon="Updates" title={filter === "All" ? "You're all caught up." : `No ${filter.toLowerCase()} updates`}
            detail="New basket requests, reservations and shop updates will appear here." /> : <EmptyState
            title="All quiet"
            body="Updates about your lists, offers and pickups will land here."
          />
        ) : (
          visible?.map((n, index) => {
            if (merchant) {
              const group = dateGroup(n.createdAt, now);
              return <View key={n.id} style={styles.group}>
                {(index === 0 || dateGroup(visible[index - 1].createdAt, now) !== group) &&
                  <Text variant="bodySm" weight="bold" accessibilityRole="header" style={styles.date}>{group}</Text>}
                <FadeIn index={index} duration={225}><MerchantNotificationCard notification={n} onPress={() => markRead(n)} /></FadeIn>
              </View>;
            }
            const tone = color.status[notificationTone(n.type)];
            return (
              <FadeIn key={n.id} duration={250}>
              <Card onPress={() => markRead(n)} style={styles.row}>
                <View style={styles.body}>
                  <View style={styles.titleRow}>
                    <TabIcon route={n.type === "BASKET_BROADCASTED" || n.type === "OFFER_SUBMITTED" ? "Requests" : "Orders"} focused={false} color={tone.strong} />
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
              </FadeIn>
            );
          })
        )}

        {merchant && hasMore && !loadingMore && !failed && <Button label="Load earlier updates" variant="secondary" onPress={loadMore} />}
        {loadingMore ? (
          <ContentSkeleton label="Loading more updates" height={72} />
        ) : null}
      </ScrollView>
    </>;
  return merchant ? <MerchantSurface title="Updates" subtitle="Requests, pickups and shop alerts" icon="Updates">{feed}</MerchantSurface> :
    <View style={styles.flex}><AppBar title="Updates" subtitle="Shop replies and pickups" onBack={() => nav.navigate("Home")} />{feed}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  filters: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  group: { gap: spacing.xs },
  date: { marginTop: spacing.sm },
  content: {
    padding: spacing.md,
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
