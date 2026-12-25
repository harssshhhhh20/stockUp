import { CustomerIcon, DiscoverySkeleton } from "../../components/CustomerUI";
import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { StatusPill } from "../../components/StatusPill";
import { LiveTimer } from "../../components/LiveTimer";
import { EmptyState } from "../../components/EmptyState";
import { BasketApi } from "../../api/endpoints";
import type { BasketHistoryItem } from "../../api/types";
import { basketStatus } from "../../theme/statusMap";
import { color, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";

const live = (basket: BasketHistoryItem) => basket.status === "ACTIVE" || basket.status === "PENDING_BROADCAST";

export function BasketsScreen() {
  const nav = useNavigation<any>();
  const [baskets, setBaskets] = useState<BasketHistoryItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      setBaskets(await BasketApi.history());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const groups = [
    { title: "Open requests", rows: baskets?.filter(live) ?? [] },
    { title: "Past requests", rows: baskets?.filter(basket => !live(basket)) ?? [] },
  ];

  return <View style={styles.screen}>
    <AppBar title="Your lists" subtitle="Track what you’ve asked shops for" plain />
    <ScrollView contentContainerStyle={[contentWidth.column, styles.content]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
      <Button label="Build a basket" icon={<CustomerIcon name="basket" />} onPress={() => nav.navigate("CreateBasket")} />
      {failed && <EmptyState title="Couldn’t refresh lists" action={<Button label="Retry" variant="secondary" onPress={load} />} />}
      {baskets == null ? (!failed && <DiscoverySkeleton label="Loading lists" />)
        : !failed && baskets.length === 0 && <EmptyState title="No lists yet" body="Build a grocery basket to ask shops what they have." />}
      {groups.filter(group => group.rows.length > 0).map(group => (
        <View key={group.title} style={styles.group}>
          <Text accessibilityRole="header" variant="h2">{group.title}</Text>
          {group.rows.map(basket => {
            const status = basketStatus(basket.status);
            const item = basket.category === "FOOD" ? "dish" : "item";
            return <Card key={basket.basketId} onPress={() => nav.navigate("BasketDetail", { basketId: basket.basketId })}>
              <View style={styles.row}>
                <View style={styles.summary}>
                  <Text variant="h3">{basket.totalItems} {item}{basket.totalItems === 1 ? "" : item === "dish" ? "es" : "s"}</Text>
                  <Text variant="bodySm" color={color.neutral.inkMuted}>
                    {new Date(basket.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                  </Text>
                  {live(basket) && <LiveTimer expiresAt={basket.expiresAt} />}
                </View>
                <StatusPill status={status.status} label={status.label} />
                <CustomerIcon name="arrow" size={16} />
              </View>
            </Card>;
          })}
        </View>
      ))}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.xl, paddingBottom: spacing.xxl },
  group: { gap: spacing.xxs },
  summary: { flex: 1, minWidth: 0, gap: spacing.xxs },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
});
