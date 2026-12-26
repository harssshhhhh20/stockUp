import { ContentSkeleton } from "../../components/ContentSkeleton";
import { FadeIn, PressableScale } from "../../components/Motion";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useLaunchReveal } from "../../components/LaunchAnimation";
import { BrandLogo } from "../../components/BrandLogo";
import { TabIcon } from "../../components/TabIcon";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { useToast } from "../../components/Toast";
import { Card } from "../../components/Card";
import { LiveTimer } from "../../components/LiveTimer";
import { EmptyState } from "../../components/EmptyState";
import { MenuCardManager } from "../../components/MenuCardManager";
import { MerchantRequestRow } from "../../components/MerchantRequestRow";
import { StoreApi, BroadcastApi, NotificationApi, OrderApi, ReservationApi } from "../../api/endpoints";
import type { AppNotification, BroadcastRecipientSummary, MerchantStats, Reservation } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import { color, radius, spacing } from "../../theme/tokens";
import { CustomerIcon } from "../../components/CustomerUI";
import { selectionFeedback } from "../../lib/interactionFeedback";
import { relativeTime } from "../../lib/relativeTime";
import { contentWidth } from "../../theme/layoutStyles";
import { animateLayout, motionTokens, useMotionEnabled } from "../../theme/motion";

export function MerchantHomeScreen() {
  const { width, fontScale } = useWindowDimensions();
  const twoColumns = fontScale < 1.45;
  const wide = width >= 1050 && fontScale < 1.3;
  const nav = useNavigation<any>();
  const { store, refresh } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const motion = useMotionEnabled();
  const headerReveal = useLaunchReveal(0.02, 0.48);
  const metricReveal = useLaunchReveal(0.25, 0.83);
  const savingAvailability = useRef(false);
  const loading = useRef(false);
  const previousRequestIds = useRef<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [performanceOpen, setPerformanceOpen] = useState(false);
  const [requests, setRequests] = useState<BroadcastRecipientSummary[] | null>(null);
  const [pickups, setPickups] = useState<Reservation[] | null>(null);
  const [pickupCount, setPickupCount] = useState<number | null>(null);
  const [activity, setActivity] = useState<AppNotification[] | null>(null);
  const [stats, setStats] = useState<MerchantStats | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [errors, setErrors] = useState({ requests: false, pickups: false, stats: false, activity: false });
  const [now, setNow] = useState(Date.now);
  const reopensAt = store?.pausedUntil ? Date.parse(store.pausedUntil) : null;
  const accepting = !!store && (store.acceptingRequests || (reopensAt !== null && reopensAt <= now));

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
      setAvailabilityOpen(false);
      toast("Couldn’t update shop availability.", "urgent");
    } finally {
      savingAvailability.current = false;
      setSaving(false);
    }
  }

  const load = useCallback(async (showRefresh = false) => {
    if (loading.current) return;
    loading.current = true;
    if (showRefresh) setRefreshing(true);
    try {
      const [requestResult, pickupResult, statsResult, activityResult] = await Promise.allSettled([
        BroadcastApi.mine(),
        ReservationApi.list("ACTIVE", 0, 5),
        OrderApi.merchantStats(30),
        NotificationApi.list(0, 4),
      ]);
      if (requestResult.status === "fulfilled") {
        const liveRequests = requestResult.value.filter(item => Date.parse(item.basketExpiresAt) > Date.now())
          .sort((a, b) => Date.parse(a.basketExpiresAt) - Date.parse(b.basketExpiresAt));
        const ids = liveRequests.map(item => item.broadcastRecipientId).join(",");
        if (previousRequestIds.current !== undefined && previousRequestIds.current !== ids) animateLayout(motion, 220);
        previousRequestIds.current = ids;
        setRequests(liveRequests);
      }
      if (pickupResult.status === "fulfilled") {
        setPickups(pickupResult.value.content);
        setPickupCount(pickupResult.value.totalElements);
      }
      if (activityResult.status === "fulfilled") setActivity(activityResult.value.content);
      if (statsResult.status === "fulfilled") setStats(statsResult.value);
      setErrors({
        requests: requestResult.status === "rejected",
        pickups: pickupResult.status === "rejected",
        stats: statsResult.status === "rejected",
        activity: activityResult.status === "rejected",
      });
    } finally {
      loading.current = false;
      setRefreshing(false);
    }
  }, [motion]);
  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => { void load(); }, 15000);
    return () => clearInterval(timer);
  }, [load]));

  return (
    <FadeIn duration={220} style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}>
        <View style={[contentWidth.column, styles.content, wide && styles.wideContent]}>
          <Animated.View style={[styles.header, headerReveal]}>
            <View style={styles.headerRow}>
              <BrandLogo launchTarget size={34} />
              <Text variant="h1" style={styles.sectionTitle} accessibilityRole="header" color={color.neutral.onBrand}>{store?.name ?? "Your shop"}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Open updates" onPress={() => nav.navigate("Updates")} style={styles.bell}>
                <TabIcon route="Updates" focused={false} color={color.neutral.onBrand} />
              </Pressable>
            </View>
            <View style={styles.statusRow}>
              <View style={styles.status}>
                <View style={[styles.statusDot, !accepting && styles.paused]} />
                <Text variant="bodySm" weight="semibold" style={styles.growingText} color={color.neutral.onBrand}>
                  {saving ? "Updating availability…" : !store ? "Shop status unavailable" : accepting ? "Accepting requests" : "Requests paused"}
                </Text>
              </View>
              <AvailabilitySwitch checked={accepting} disabled={!store || saving} motion={motion}
                onPress={() => {
                  if (savingAvailability.current) return;
                  selectionFeedback();
                  if (accepting) {
                    animateLayout(motion);
                    setAvailabilityOpen(open => !open);
                  } else void availability("OPEN");
                }} />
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
                <Button label="Pause until I reopen" variant="basket" disabled={saving}
                  onPress={() => availability("PAUSE_UNTIL_REOPENED")} />
                <Pressable accessibilityRole="button" disabled={saving} style={styles.action} onPress={() => {
                  animateLayout(motion);
                  setAvailabilityOpen(false);
                }}>
                  <Text variant="bodySm" color={color.neutral.onBrand}>Keep accepting</Text>
                </Pressable>
              </View>
            )}
          </Animated.View>
          <Animated.View style={[styles.metricGrid, metricReveal]}>
            {[
              { label: "Requests to answer", icon: "Requests", value: requests?.length, error: errors.requests, action: () => nav.navigate("Requests") },
              { label: "Active pickups", icon: "Orders", value: pickupCount, error: errors.pickups, action: () => nav.navigate("Orders") },
              { label: "Completed · last 30 days", icon: "Orders", value: stats?.ordersCompleted, error: errors.stats },
              { label: "Response rate · last 30 days", icon: "Updates", value: stats?.answeredRate == null ? null : `${Math.round(stats.answeredRate * 100)}%`, error: errors.stats },
            ].map((metric, index) => {
              const ready = index < 2 ? metric.value != null : stats != null;
              return <FadeIn key={metric.label} index={index} duration={250} style={twoColumns ? styles.halfMetric : styles.fullMetric}>
                {!ready && !metric.error ? <ContentSkeleton label={`Loading ${metric.label}`} height={112} />
                  : <MetricTile label={metric.label} icon={metric.icon} value={metric.value ?? "Unavailable"} onPress={metric.action} />}
              </FadeIn>;
            })}
          </Animated.View>
          <View style={[styles.queues, wide && styles.queueColumns]}>
            <View style={[styles.section, wide && styles.queueColumn]}>
              <SectionHeading title="Incoming requests" action="View requests" onPress={() => nav.navigate("Requests")} />
              {errors.requests && <Retry title="Couldn’t refresh requests" onRetry={() => load()} />}
              {requests == null ? (errors.requests ? null : <ContentSkeleton label="Loading requests" height={74} />)
                : requests.length === 0 ? (errors.requests ? null :
                  <QueueEmpty route="Requests" title="You’re caught up" body="New baskets from nearby shoppers will appear here." />)
                : requests.slice(0, 4).map((item, index) => <FadeIn key={item.broadcastRecipientId} index={index} duration={250}>
                  <MerchantRequestRow request={item} showReceivedAt
                    onPress={() => nav.navigate("RespondToRequest", { recipientId: item.broadcastRecipientId })} />
                </FadeIn>)}
            </View>

            <View style={[styles.section, wide && styles.queueColumn]}>
              <SectionHeading title="Active pickups" action="View pickups" onPress={() => nav.navigate("Orders")} />
              {errors.pickups && <Retry title="Couldn’t refresh pickups" onRetry={() => load()} />}
              {pickups == null ? (errors.pickups ? null : <ContentSkeleton label="Loading pickups" height={74} />)
                : pickups.length === 0 ? (errors.pickups ? null :
                  <QueueEmpty route="Orders" title="No active pickups" body="Reservations will appear here when customers confirm them." />)
                : pickups.map(pickup => (
                  <Card key={pickup.id} onPress={() => nav.navigate("MerchantReservationDetail", { reservationId: pickup.id })}>
                    <Text variant="caption" color={color.neutral.inkMuted}>Pickup {pickup.id.slice(0, 8)}</Text>
                    <Text variant="h3">{pickup.readyAt ? "Ready for collection" : pickup.estimatedReadyAt ? "Preparing" : "Pickup confirmed"}</Text>
                    {pickup.expiresAt && <LiveTimer expiresAt={pickup.expiresAt} label="Collect by" />}
                    <Text variant="bodySm" weight="semibold">Verify pickup</Text>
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
              <View style={styles.metricIcon}>
                <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false} aria-hidden>
                  <Path d="M4 19h16M7 15v-3m5 3V8m5 7V5" stroke={color.neutral.ink}
                    fill="none" strokeWidth={1.8} strokeLinecap="round" />
                </Svg>
              </View>
              <View style={styles.sectionTitle}>
                <Text variant="h2">Shop performance</Text>
                <Text variant="bodySm" color={color.neutral.inkMuted}>Last 30 days</Text>
              </View>
              <CustomerIcon name={performanceOpen ? "down" : "arrow"} tint={color.neutral.ink} />
            </Pressable>
            {performanceOpen && <>
              {errors.stats && <Retry title="Couldn’t refresh performance" onRetry={() => load()} />}
              {stats ? <Performance stats={stats} /> : !errors.stats && <ContentSkeleton label="Loading performance" lines={4} />}
            </>}
          </View>

          <View style={styles.section}>
            <SectionHeading title="Recent activity" action="View all" onPress={() => nav.navigate("Updates")} />
            {errors.activity && <Retry title="Couldn’t refresh activity" onRetry={() => load()} />}
            {activity == null && !errors.activity && <ContentSkeleton label="Loading recent activity" lines={4} />}
            {activity?.length === 0 && !errors.activity && <Text variant="bodySm" color={color.neutral.inkMuted}>No updates yet.</Text>}
            {activity?.map(item => (
              <View key={item.id} style={styles.activityRow}>
                <TabIcon route={item.type === "BASKET_BROADCASTED" ? "Requests" : "Orders"} focused={false} color={color.neutral.ink} />
                <View style={styles.sectionTitle}>
                  <Text variant="bodySm" weight={item.read ? "regular" : "semibold"}>{item.title}</Text>
                  <Text variant="caption" color={color.neutral.inkMuted}>{relativeTime(item.createdAt)}{item.read ? "" : " · Unread"}</Text>
                </View>
              </View>
            ))}
          </View>
          {store?.businessType === "RESTAURANT" && <MenuCardManager storeId={store.storeId} />}
        </View>
      </ScrollView>
    </FadeIn>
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

function AvailabilitySwitch({ checked, disabled, motion, onPress }: {
  checked: boolean; disabled: boolean; motion: boolean; onPress: () => void;
}) {
  const position = useRef(new Animated.Value(checked ? 20 : 0)).current;
  useEffect(() => {
    const target = checked ? 20 : 0;
    if (!motion) {
      position.setValue(target);
      return;
    }
    const slide = Animated.spring(position, {
      toValue: target,
      ...motionTokens.radiusSelectionSpring,
      useNativeDriver: motionTokens.native,
      overshootClamping: true,
    });
    slide.start();
    return () => slide.stop();
  }, [checked, motion, position]);

  return (
    <Pressable accessibilityRole="switch" accessibilityLabel="Accepting requests"
      accessibilityState={{ checked, disabled }}
      accessibilityHint={checked ? "Opens pause options" : "Reopens your shop"}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.availabilitySwitch, (disabled || pressed) && styles.switchDimmed]}>
      <View style={[styles.switchTrack, checked && styles.switchTrackOn]}>
        <Animated.View style={[styles.switchThumb, { transform: [{ translateX: position }] }]} />
      </View>
    </Pressable>
  );
}

function MetricTile({ label, icon, value, onPress }: { label: string; icon: string; value: string | number; onPress?: () => void }) {
  const body = <>
    <View style={styles.headerRow}>
      <View style={styles.metricIcon}><TabIcon route={icon} focused={false} color={color.neutral.ink} /></View>
      {onPress && <CustomerIcon name="arrow" tint={color.neutral.ink} />}
    </View>
    <FadeIn key={value} from={6} duration={200}>
      <Text variant={value === "Unavailable" ? "bodySm" : "h2"} style={styles.tileValue}>{value}</Text>
    </FadeIn>
    <Text variant="bodySm" color={color.neutral.inkMuted}>{label}</Text>
  </>;
  return onPress ? <PressableScale style={styles.metricTile} onPress={onPress} scaleTo={0.97}
    accessibilityLabel={`${label}, ${value}`}>{body}</PressableScale> : <View style={styles.metricTile}>{body}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { backgroundColor: color.neutral.ink, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  bell: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  metricGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.xs },
  halfMetric: { width: "49%" },
  fullMetric: { width: "100%" },
  metricTile: { minHeight: 112, padding: spacing.sm, gap: spacing.xxs, backgroundColor: color.neutral.surface,
    borderRadius: radius.lg, borderWidth: 1, borderColor: color.neutral.border },
  metricIcon: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: color.brand[100], alignItems: "center", justifyContent: "center" },
  activityRow: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.border },
  statusRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", columnGap: spacing.sm },
  status: { flexDirection: "row", alignItems: "center", gap: spacing.xs, flex: 1, minWidth: 0 },
  growingText: { flexShrink: 1 },
  availabilitySwitch: { width: 52, minHeight: 44, alignItems: "flex-end", justifyContent: "center" },
  switchDimmed: { opacity: 0.72 },
  switchTrack: { width: 46, height: 26, borderRadius: radius.pill, padding: 3, justifyContent: "center",
    backgroundColor: color.neutral.borderStrong },
  switchTrackOn: { backgroundColor: color.brand[300] },
  switchThumb: { width: 20, height: 20, borderRadius: radius.pill, backgroundColor: color.neutral.ink },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.brand[300] },
  paused: { backgroundColor: color.status.attention.soft },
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
  performance: { backgroundColor: color.brand[300], borderRadius: radius.lg, paddingHorizontal: spacing.sm },
  performanceToggle: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs },
  metrics: { paddingBottom: spacing.sm },
  metric: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.xs, gap: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.borderStrong },
  metricLabel: { flex: 1, minWidth: 0 },
  tileValue: { fontVariant: ["tabular-nums"] },
  metricValue: { flexShrink: 1, textAlign: "right", fontVariant: ["tabular-nums"] },
});
