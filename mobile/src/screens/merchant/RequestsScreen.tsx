import { StockUpBasketLoader } from "../../components/StockUpBasketLoader";
import React, { useCallback, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { MerchantRequestRow } from "../../components/MerchantRequestRow";
import { BroadcastApi } from "../../api/endpoints";
import type { BroadcastRecipientSummary } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import { color, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";

export function RequestsScreen() {
  const nav = useNavigation<any>();
  const { store, refreshMerchantState } = useAuth();
  const [rows, setRows] = useState<BroadcastRecipientSummary[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await BroadcastApi.mine();
      setRows([...data].sort((a, b) => Date.parse(a.basketExpiresAt) - Date.parse(b.basketExpiresAt)));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
    await refreshMerchantState().catch(() => undefined);
  }, [refreshMerchantState]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return <View style={styles.screen}>
    <AppBar title="Requests" subtitle={store?.name ?? "Your shop"} />
    <FlatList
      data={rows ?? undefined}
      keyExtractor={item => item.broadcastRecipientId}
      contentContainerStyle={[contentWidth.column, styles.content]}
      refreshing={refreshing}
      onRefresh={load}
      ListHeaderComponent={failed ? <EmptyState title="Couldn’t refresh requests"
        action={<Button label="Retry" onPress={load} variant="secondary" />} /> : undefined}
      ListEmptyComponent={failed ? undefined : rows == null ? <StockUpBasketLoader size="section" label="Loading requests" />
        : <EmptyState title="No requests right now" body="When a shopper asks about groceries, their basket appears here." />}
      renderItem={({ item }) => <MerchantRequestRow request={item} onPress={() =>
        nav.navigate("RespondToRequest", { recipientId: item.broadcastRecipientId })} />}
    />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, paddingBottom: spacing.xxl },
});
