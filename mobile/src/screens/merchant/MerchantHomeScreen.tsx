import { StockUpBasketLoader } from "../../components/StockUpBasketLoader";
import { FadeIn } from "../../components/Motion";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TabIcon } from "../../components/TabIcon";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { useToast } from "../../components/Toast";
import { Card } from "../../components/Card";
import { LiveTimer } from "../../components/LiveTimer";
import { EmptyState } from "../../components/EmptyState";
import { MenuCardManager } from "../../components/MenuCardManager";
import { MerchantRequestRow } from "../../components/MerchantRequestRow";
import { StoreApi, BroadcastApi, OrderApi, ReservationApi } from "../../api/endpoints";
import type { BroadcastRecipientSummary, MerchantStats, Reservation } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import { color, frost, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { animateLayout, useMotionEnabled } from "../../theme/motion";

export function MerchantHomeScreen() {
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 1050 && fontScale < 1.3;
  const nav = useNavigation<any>();
  const { store, refresh } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const motion = useMotionEnabled();
  const savingAvailability = useRef(false);
  const loading = useRef(false);
  const [saving, setSaving] = useState(false);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [performanceOpen, setPerformanceOpen] = useState(false);
  const [requests, setRequests] = useState<BroadcastRecipientSummary[] | null>(null);
  const [pickups, setPickups] = useState<Reservation[] | null>(null);
  const [stats, setStats] = useState<MerchantStats | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [errors, setErrors] = useState({ requests: false, pickups: false, stats: false });
  const [now, setNow] = useState(Date.now);
  const reopensAt = store?.pausedUntil ? Date.parse(store.pausedUntil) : null;
  const accepting = store?.acceptingRequests !== false || (reopensAt !== null && reopensAt <= now);

  useEffect(() => {
    if (reopensAt === null || !Number.isFinite(reopensAt)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, reopensAt - Date.now()));
    return () => clearTimeout(timer);
  }, [reopensAt]);

  async function availability(mode: Parameters<typeof StoreApi.availability>[0]) {
    if (savingAvailability.current) return;
    savingAvailability.current = true;
    setSaving(true);
    try {
      await StoreApi.availability(mode);
      await refresh();
      animateLayout(motion);
      setAvailabilityOpen(false);
    } catch {
      toast("Couldn’t update shop availability.", "urgent");
    } finally {
      savingAvailability.current = false;
      setSaving(false);
    }
  }

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    setRefreshing(true);
    try {
      const [requestResult, pickupResult, statsResult] = await Promise.allSettled([
        BroadcastApi.mine(),
        ReservationApi.list("ACTIVE", 0, 5),
        OrderApi.merchantStats(30),
      ]);
      if (requestResult.status === "fulfilled") {
        setRequests([...requestResult.value].sort((a, b) => Date.parse(a.basketExpiresAt) - Date.parse(b.basketExpiresAt)));
      }
      if (pickupResult.status === "fulfilled") setPickups(pickupResult.value.content);
      if (statsResult.status === "fulfilled") setStats(statsResult.value);
      setErrors({
        requests: requestResult.status === "rejected",
        pickups: pickupResult.status === "rejected",
        stats: statsResult.status === "rejected",
      });
    } finally {
      loading.current = false;
      setRefreshing(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
        <View style={styles.header}>
          <View style={[contentWidth.column, styles.headerContent]}>
            <Text variant="hero" accessibilityRole="header" color={color.neutral.onBrand}>{store?.name ?? "Your shop"}</Text>
            <View style={styles.statusRow}>
              <View style={styles.status}>
                <View style={[styles.statusDot, !accepting && styles.paused]} />
                <Text variant="bodySm" weight="bold" color={color.neutral.onBrand}>
                  {accepting ? "Accepting requests" : "Requests paused"}
                </Text>
              </View>
              <Pressable accessibilityRole="button" disabled={saving}
                accessibilityState={{ disabled: saving, expanded: accepting ? availabilityOpen : undefined }}
                style={styles.action}
                onPress={() => {
                  if (accepting) {
                    animateLayout(motion);
                    setAvailabilityOpen((open) => !open);
                  } else {
                    void availability("OPEN");
                  }
                }}>
                <Text variant="bodySm" weight="bold" color={color.neutral.onBrand} style={styles.link}>
                  {saving ? "Updating…" : accepting ? availabilityOpen ? "Keep accepting" : "Pause requests" : "Reopen shop"}
                </Text>
              </Pressable>
            </View>
            {!accepting && reopensAt !== null && Number.isFinite(reopensAt) && (
              <Text variant="bodySm" color={color.neutral.onBrand}>
                Reopens at {new Date(reopensAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
              </Text>
            )}
            {accepting && availabilityOpen && (
              <View style={styles.pauseOptions}>
                <Button label="Pause for 30 minutes" variant="basket" disabled={saving}
                  onPress={() => availability("PAUSE_30_MINUTES")} />
                <Button label="Pause until I reopen" variant="secondary" disabled={saving}
                  onPress={() => availability("PAUSE_UNTIL_REOPENED")} />
              </View>
            )}
          </View>
        </View>

        <View style={[contentWidth.column, styles.content, wide && styles.wideContent]}>
          <View style={[styles.queues, wide && styles.queueColumns]}>
            <View style={[styles.section, wide && styles.queueColumn]}>
              <SectionHeading title="Requests to answer" action="View requests" onPress={() => nav.navigate("Requests")} />
              {errors.requests && <Retry title="Couldn’t refresh requests" onRetry={load} />}
              {requests == null ? (errors.requests ? null : <StockUpBasketLoader size="section" label="Loading requests" />)
                : requests.length === 0 ? (errors.requests ? null :
                  <QueueEmpty route="Requests" title="You’re caught up" body="New baskets from nearby shoppers will appear here." />)
                : requests.slice(0, 4).map((item, index) => <FadeIn key={item.broadcastRecipientId} index={index}>
                  <MerchantRequestRow request={item}
                    onPress={() => nav.navigate("RespondToRequest", { recipientId: item.broadcastRecipientId })} />
                </FadeIn>)}
            </View>

            <View style={[styles.section, wide && styles.queueColumn]}>
              <SectionHeading title="Pickups" action="View pickups" onPress={() => nav.navigate("Orders")} />
              {errors.pickups && <Retry title="Couldn’t refresh pickups" onRetry={load} />}
              {pickups == null ? (errors.pickups ? null : <StockUpBasketLoader size="section" label="Loading pickups" />)
                : pickups.length === 0 ? (errors.pickups ? null :
                  <QueueEmpty route="Orders" title="No active pickups" body="Reservations will appear here when customers confirm them." />)
                : pickups.map(pickup => (
                  <Card key={pickup.id} onPress={() => nav.navigate("MerchantReservationDetail", { reservationId: pickup.id })}>
                    <Text variant="h3">{pickup.readyAt ? "Ready for collection" : pickup.estimatedReadyAt ? "Preparing" : "Pickup confirmed"}</Text>
                    {pickup.expiresAt && <LiveTimer expiresAt={pickup.expiresAt} label="Collect by" />}
                  </Card>
                ))}
            </View>
          </View>
          <View style={styles.performance}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: performanceOpen }}
              accessibilityLabel={performanceOpen ? "Hide performance" : "View performance"}
              style={styles.performanceToggle} onPress={() => {
                animateLayout(motion);
                setPerformanceOpen((open) => !open);
              }}>
              <View style={styles.sectionTitle}>
                <Text variant="h2">Shop performance</Text>
                <Text variant="bodySm" color={color.neutral.inkMuted}>Last 30 days</Text>
              </View>
              <Text variant="bodySm" weight="bold" color={color.brand[700]}>{performanceOpen ? "Hide" : "View"}</Text>
            </Pressable>
            {performanceOpen && <>
              {errors.stats && <Retry title="Couldn’t refresh performance" onRetry={load} />}
              {stats ? <Performance stats={stats} /> : !errors.stats && <StockUpBasketLoader size="section" label="Loading performance" />}
            </>}
          </View>

          {store?.businessType === "RESTAURANT" && <MenuCardManager storeId={store.storeId} />}
        </View>
      </ScrollView>
    </View>
  );
}

function SectionHeading({ title, action, onPress }: { title: string; action: string; onPress: () => void }) {
  return (
    <View style={styles.sectionHeading}>
      <Text variant="h2" accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      <Pressable accessibilityRole="button" style={styles.action} onPress={onPress}>
        <Text variant="bodySm" weight="bold" color={color.brand[700]}>{action}</Text>
      </Pressable>
    </View>
  );
}

function QueueEmpty({ route, title, body }: { route: string; title: string; body: string }) {
  return (
    <View style={styles.empty}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.emptyIcon}>
        <TabIcon route={route} focused={false} color={color.brand[700]} />
      </View>
      <View style={styles.sectionTitle}>
        <Text variant="h3">{title}</Text>
        <Text variant="bodySm" color={color.neutral.inkMuted}>{body}</Text>
      </View>
    </View>
  );
}

function Retry({ title, onRetry }: { title: string; onRetry: () => void }) {
  return <EmptyState title={title} action={<Button label="Retry" variant="secondary" onPress={onRetry} />} />;
}

function Performance({ stats }: { stats: MerchantStats }) {
  const pct = (value: number | null) => value == null ? "Not enough data" : `${Math.round(value * 100)}%`;
  const seconds = stats.averageResponseSeconds;
  const metrics = [
    ["Completed pickups", String(stats.ordersCompleted)],
    ["Average reply", seconds == null ? "Not enough data" : seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m`],
    ["Requests answered", pct(stats.answeredRate)],
    ["Pickup completion", pct(stats.completionRate)],
    ["Cancellation rate", pct(stats.cancellationRate)],
    ["Repeat customers", pct(stats.repeatCustomerRate)],
    ["Different shoppers", String(stats.distinctCustomers)],
    ["Bharosa", String(stats.bharosaScore)],
  ];
  return <View style={styles.metrics}>
    {metrics.map(([label, value]) => <View key={label} style={styles.metric}>
      <Text variant="bodySm" style={styles.metricLabel}>{label}</Text>
      <Text variant="bodySm" weight="bold" style={styles.metricValue}>{value}</Text>
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { backgroundColor: color.brand[700] },
  headerContent: { paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, gap: spacing.xs },
  statusRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", columnGap: spacing.sm },
  status: { flexDirection: "row", alignItems: "center", gap: spacing.xs, maxWidth: "100%" },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#94DFC0" },
  paused: { backgroundColor: "#F4CC7C" },
  link: { textDecorationLine: "underline" },
  pauseOptions: { gap: spacing.xs, marginTop: spacing.xs },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.md },
  wideContent: { maxWidth: 940 },
  queues: { gap: spacing.lg },
  queueColumns: { flexDirection: "row", alignItems: "flex-start" },
  queueColumn: { flex: 1, minWidth: 0 },
  section: { gap: spacing.xs, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.borderStrong },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  sectionTitle: { flex: 1, minWidth: 0, gap: spacing.xxs },
  action: { minHeight: 44, justifyContent: "center", maxWidth: "48%" },
  empty: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  emptyIcon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", backgroundColor: color.brand[100], borderRadius: radius.md },
  performance: { backgroundColor: color.brand[100], borderRadius: radius.md, paddingHorizontal: spacing.sm },
  performanceToggle: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs },
  metrics: { paddingBottom: spacing.sm },
  metric: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.xs, gap: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.borderStrong },
  metricLabel: { flex: 1, minWidth: 0 },
  metricValue: { flexShrink: 1, textAlign: "right", fontVariant: ["tabular-nums"] },
});
