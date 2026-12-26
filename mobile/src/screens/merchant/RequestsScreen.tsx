import { ContentSkeleton } from "../../components/ContentSkeleton";
import { FadeIn } from "../../components/Motion";
import React, { useCallback, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { MerchantRequestRow } from "../../components/MerchantRequestRow";
import { BroadcastApi } from "../../api/endpoints";
import type { BroadcastRecipientSummary } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import { spacing } from "../../theme/tokens";
import { animateLayout, useMotionEnabled } from "../../theme/motion";
import { contentWidth } from "../../theme/layoutStyles";

export function RequestsScreen() {
  const nav = useNavigation<any>();
  const { store, refreshMerchantState } = useAuth();
  const [rows, setRows] = useState<BroadcastRecipientSummary[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const motion = useMotionEnabled();
  const previous = useRef<string | null>(null);
  const inFlight = useRef(false);
  const load = useCallback(async (manual = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (manual) setRefreshing(true);
    try {
      const data = await BroadcastApi.mine();
      const next = data.filter(item => Date.parse(item.basketExpiresAt) > Date.now())
        .sort((a, b) => Date.parse(a.basketExpiresAt) - Date.parse(b.basketExpiresAt));
      const ids = next.map(item => item.broadcastRecipientId).join(",");
      if (previous.current != null && previous.current !== ids) animateLayout(motion, 220);
      previous.current = ids;
      setRows(next);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, [motion]);
  useFocusEffect(useCallback(() => {
    void load();
    void refreshMerchantState().catch(() => undefined);
    const timer = setInterval(() => { void load(); }, 15000);
    return () => clearInterval(timer);
  }, [load, refreshMerchantState]));

  return <View style={styles.screen}>
    <AppBar dark title="Requests" subtitle={store?.name ?? "Your shop"} />
    <FlatList
      data={rows ?? undefined}
      keyExtractor={item => item.broadcastRecipientId}
      contentContainerStyle={[contentWidth.column, styles.content]}
      refreshing={refreshing}
      onRefresh={() => load(true)}
      ListHeaderComponent={<View style={styles.header}>
        {rows && <Text variant="h2" accessibilityRole="header">{rows.length} pending {rows.length === 1 ? "request" : "requests"}</Text>}
        {failed && <EmptyState title="Couldn’t refresh requests" action={<Button label="Retry" onPress={() => load(true)} variant="secondary" />} />}
      </View>}
      ListEmptyComponent={failed ? undefined : rows == null ? <ContentSkeleton label="Loading requests" height={80} />
        : <EmptyState title="No requests right now" body="When a shopper asks about groceries, their basket appears here." />}
      renderItem={({ item, index }) => <FadeIn index={index} duration={250}>
        <MerchantRequestRow request={item} showReceivedAt onPress={() =>
          nav.navigate("RespondToRequest", { recipientId: item.broadcastRecipientId })} />
      </FadeIn>}
    />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingBottom: spacing.xs },
  content: { padding: spacing.md, paddingBottom: spacing.xxl },
});
