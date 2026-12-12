import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { useToast } from "../../components/Toast";
import { Card } from "../../components/Card";
import { LiveTimer } from "../../components/LiveTimer";
import { EmptyState, ListSkeleton } from "../../components/EmptyState";
import { MenuCardManager } from "../../components/MenuCardManager";
import { MerchantRequestRow } from "../../components/MerchantRequestRow";
import { StoreApi, BroadcastApi, OrderApi, ReservationApi } from "../../api/endpoints";
import type { BroadcastRecipientSummary, MerchantStats, Reservation } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import { color, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";

export function MerchantHomeScreen() {
  const nav = useNavigation<any>();
  const { store, refresh } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [performanceOpen, setPerformanceOpen] = useState(false);
  const [requests, setRequests] = useState<BroadcastRecipientSummary[] | null>(null);
  const [pickups, setPickups] = useState<Reservation[] | null>(null);
  const [stats, setStats] = useState<MerchantStats | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [errors, setErrors] = useState({ requests: false, pickups: false, stats: false });
  const accepting = store?.acceptingRequests !== false || (!!store.pausedUntil && Date.parse(store.pausedUntil) <= Date.now());

  async function availability(mode: Parameters<typeof StoreApi.availability>[0]) {
    setSaving(true);
    try {
      await StoreApi.availability(mode);
      await refresh();
      setAvailabilityOpen(false);
    } catch {
      toast("Couldn’t update shop availability.", "urgent");
    } finally {
      setSaving(false);
    }
  }

  const load = useCallback(async () => {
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
      setRefreshing(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return <View style={styles.screen}>
    <AppBar title={store?.name ?? "Your shop"} subtitle={accepting ? "Accepting requests" : "Requests paused"} />
    <ScrollView contentContainerStyle={[contentWidth.column, styles.content]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
      <View style={styles.sectionHeading}>
        <Text variant="h2" accessibilityRole="header" style={styles.sectionTitle}>Requests to answer</Text>
        <Button label="View requests" variant="ghost" fullWidth={false} style={styles.sectionAction} onPress={() => nav.navigate("Requests")} />
      </View>
      {errors.requests && <Retry title="Couldn’t refresh requests" onRetry={load} />}
      {requests == null ? (errors.requests ? null : <ListSkeleton label="Loading requests" />)
        : requests.length === 0 ? (errors.requests ? null : <EmptyState title="No requests to answer" />)
        : requests.slice(0, 4).map(item => <MerchantRequestRow key={item.broadcastRecipientId} request={item}
          onPress={() => nav.navigate("RespondToRequest", { recipientId: item.broadcastRecipientId })} />)}

      <View style={styles.sectionHeading}>
        <Text variant="h2" accessibilityRole="header" style={styles.sectionTitle}>Pickups</Text>
        <Button label="View pickups" variant="ghost" fullWidth={false} style={styles.sectionAction} onPress={() => nav.navigate("Orders")} />
      </View>
      {errors.pickups && <Retry title="Couldn’t refresh pickups" onRetry={load} />}
      {pickups == null ? (errors.pickups ? null : <ListSkeleton label="Loading pickups" />)
        : pickups.length === 0 ? (errors.pickups ? null : <EmptyState title="No active pickups" />)
        : pickups.map(pickup => (
          <Card key={pickup.id} onPress={() => nav.navigate("MerchantReservationDetail", { reservationId: pickup.id })}>
            <Text variant="h3">{pickup.readyAt ? "Ready for collection" : pickup.estimatedReadyAt ? "Preparing" : "Pickup confirmed"}</Text>
            {pickup.expiresAt && <LiveTimer expiresAt={pickup.expiresAt} label="Collect by" />}
          </Card>
        ))}

      <View style={styles.settings}>
        {!accepting && store?.pausedUntil && <Text variant="bodySm">Reopens at {new Date(store.pausedUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</Text>}
        {accepting ? (
          <>
            <Button variant="secondary" label={availabilityOpen ? "Keep accepting requests" : "Pause requests"}
              onPress={() => setAvailabilityOpen(!availabilityOpen)} disabled={saving} />
            {availabilityOpen && <>
              <Button label="Pause for 30 minutes" disabled={saving} onPress={() => availability("PAUSE_30_MINUTES")} />
              <Button label="Pause until I reopen" variant="secondary" disabled={saving} onPress={() => availability("PAUSE_UNTIL_REOPENED")} />
            </>}
          </>
        ) : <Button label="Reopen shop" loading={saving} onPress={() => availability("OPEN")} />}
        <Button label={performanceOpen ? "Hide performance" : "View performance"} variant="ghost"
          onPress={() => setPerformanceOpen(!performanceOpen)} />
        {performanceOpen && <>
          <Text variant="h2" accessibilityRole="header">Last 30 days</Text>
          {errors.stats && <Retry title="Couldn’t refresh performance" onRetry={load} />}
          {stats ? <Performance stats={stats} /> : !errors.stats && <ListSkeleton label="Loading performance" />}
        </>}
        {store?.businessType === "RESTAURANT" && <MenuCardManager storeId={store.storeId} />}
      </View>
    </ScrollView>
  </View>;
}

function Retry({ title, onRetry }: { title: string; onRetry: () => void }) {
  return <EmptyState title={title} action={<Button label="Retry" variant="secondary" onPress={onRetry} />} />;
}

function Performance({ stats }: { stats: MerchantStats }) {
  const pct = (value: number | null) => value == null ? "—" : `${Math.round(value * 100)}%`;
  const seconds = stats.averageResponseSeconds;
  const metrics = [
    ["Completed pickups", String(stats.ordersCompleted)],
    ["Average reply", seconds == null ? "—" : seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m`],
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
      <Text variant="mono" weight="bold">{value}</Text>
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.neutral.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxxl },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  sectionTitle: { flex: 1, minWidth: 0 },
  sectionAction: { flexShrink: 1, maxWidth: "44%", paddingHorizontal: spacing.xs },
  settings: { gap: spacing.xs, marginTop: spacing.xl },
  metrics: { backgroundColor: color.neutral.surface },
  metric: { flexDirection: "row", alignItems: "center", padding: spacing.sm, gap: spacing.xs, borderBottomWidth: 1, borderBottomColor: color.neutral.border },
  metricLabel: { flex: 1 },
});
