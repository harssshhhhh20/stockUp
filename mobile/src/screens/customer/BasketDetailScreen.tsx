import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { StatusPill } from "../../components/StatusPill";
import { LiveTimer } from "../../components/LiveTimer";
import { EmptyState, ListSkeleton } from "../../components/EmptyState";
import { useToast } from "../../components/Toast";
import { BasketApi, BharosaApi, MerchantOfferApi, ReservationApi } from "../../api/endpoints";
import { BasketDetails, BharosaResponse, MerchantOfferSummary } from "../../api/types";
import { BharosaBadge } from "../../components/BharosaBadge";
import { BharosaSheet } from "../../components/BharosaSheet";
import { basketStatus, offerItemStatus } from "../../theme/statusMap";
import { color, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { ApiError } from "../../api/client";
import { unitLabel } from "../../lib/units";
import { formatShopDistance } from "../../lib/placeAddress";

export function BasketDetailScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { basketId } = route.params as { basketId: string };
  const toast = useToast();

  const [basket, setBasket] = useState<BasketDetails | null>(null);
  const [offers, setOffers] = useState<MerchantOfferSummary[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reservingId, setReservingId] = useState<string | null>(null);
  // Trust, keyed by store, so each reply can carry its own reputation.
  const [bharosa, setBharosa] = useState<Record<string, BharosaResponse>>({});
  const [openSheet, setOpenSheet] = useState<BharosaResponse | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const requestId = React.useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    const [b, o] = await Promise.allSettled([
      BasketApi.detail(basketId),
      MerchantOfferApi.forBasket(basketId),
    ]);
    if (id !== requestId.current) return;
    setLoadError(b.status === "rejected" ? "Couldn’t refresh this list."
      : o.status === "rejected" ? "Couldn’t refresh shop replies." : null);
    if (b.status === "fulfilled") setBasket(b.value);
    if (o.status === "rejected") return;
    const list = o.value;
    setOffers(list);

    // Reputation is fetched per replying shop. Failures are silent: a missing
    // score should never stop someone seeing that a shop has their milk.
    const results = await Promise.allSettled(
      list.map((offer) => BharosaApi.forStore(offer.storeId))
    );
    const next: Record<string, BharosaResponse> = {};
    results.forEach((r) => {
      if (r.status === "fulfilled" && r.value?.storeId) next[r.value.storeId] = r.value;
    });
    if (id === requestId.current) setBharosa(next);
  }, [basketId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const receivingReplies = basket?.status === "PENDING_BROADCAST" || basket?.status === "ACTIVE";
  useFocusEffect(
    useCallback(() => {
      if (!receivingReplies) return;
      let focused = true;
      let timer: ReturnType<typeof setTimeout>;
      const refreshStatus = async () => {
        await load();
        if (focused) timer = setTimeout(refreshStatus, 5000);
      };
      timer = setTimeout(refreshStatus, 5000);
      return () => {
        focused = false;
        clearTimeout(timer);
      };
    }, [receivingReplies, load])
  );

  async function reserve(offerId: string) {
    setReservingId(offerId);
    try {
      const res = await ReservationApi.reserve(offerId);
      toast("Reserved! The shop is confirming 🎉", "positive");
      nav.navigate("ReservationDetail", { reservationId: res.id });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't reserve", "urgent");
    } finally {
      setReservingId(null);
    }
  }

  // Once any reply is reserved, every other shop's button goes away with it —
  // you can only collect this list from one place.
  const reservedOffer = (offers ?? []).find((o) => o.status === "RESERVED") ?? null;

  const s = basket ? basketStatus(basket.status) : null;
  const live = basket?.status === "ACTIVE" || basket?.status === "PENDING_BROADCAST";

  return (
    <View style={styles.flex}>
      <AppBar title="Your list" onBack={() => nav.goBack()} />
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
      >
        {loadError && <Card><Text>{loadError}</Text><Button label="Retry" onPress={load} /></Card>}
        {!basket ? (loadError ? null :
          <ListSkeleton label="Loading your list" />
        ) : (
          <>
            <Card>
              <View style={styles.rowBetween}>
                {s ? <StatusPill status={s.status} label={s.label} /> : null}
                {live ? <LiveTimer expiresAt={basket.expiresAt} label="open" /> : null}
              </View>
              <View style={styles.items}>
                {basket.items.map((item, i) => (
                  <View key={i} style={styles.itemRow}>
                    <Text variant="body" weight="semibold" style={styles.itemName}>
                      {item.productName}
                    </Text>
                    <Text variant="mono" color={color.neutral.inkMuted}>
                      {item.quantity} {unitLabel(item.unit)}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>

            {basket.category === "GROCERY" && <Button label="Use this list again" variant="secondary" onPress={() => nav.navigate("CreateBasket", { category: basket.category, repeatItems: basket.items })} />}
            <Text variant="h2" style={styles.sectionTitle}>
              {basket.category === "FOOD" ? "Replies from restaurants" : "Replies from shops"}
            </Text>

            {basket.status === "NO_MATCHING_STORES" ? (
              <EmptyState title="No matching shops" body="Try a wider search area for this list." />
            ) : offers === null ? (loadError ? null :
              <ListSkeleton label="Loading shop replies" />
            ) : offers.length === 0 ? (
              <EmptyState
                title={
                  live
                    ? basket.category === "FOOD"
                      ? "Waiting for restaurants"
                      : "Waiting for shops"
                    : "No replies came in"
                }
                body={
                  basket.category === "FOOD"
                    ? live
                      ? "Restaurants are looking at your order right now. Replies show up here."
                      : "No restaurant replied before this order expired. Try again with a wider distance."
                    : live
                    ? "Nearby shops are looking at your list right now. Replies show up here."
                    : "No shop replied before this list expired. Try again with a wider distance."
                }
              />
            ) : (
              offers.map((offer) => {
                const full = offer.items.filter(i=>i.status === "AVAILABLE").length;
                const partial = offer.items.filter(i=>i.status === "PARTIAL");
                const missing = offer.items.filter(i=>i.status === "NOT_AVAILABLE");
                const showItems = expanded.has(offer.merchantOfferId);
                const canReserve =
                  offer.status === "SUBMITTED" &&
                  offer.items.some((item) => item.status !== "NOT_AVAILABLE") &&
                  basket.status === "ACTIVE" &&
                  !reservedOffer &&
                  reservingId === null;
                return (
                  <Card key={offer.merchantOfferId} style={styles.offerSection}>
                    <View style={styles.rowBetween}>
                      <Text variant="h3" style={{flex:1,minWidth:0}}>{offer.storeName}</Text>
                      {Number.isFinite(offer.distanceKm) && <Text variant="bodySm">{formatShopDistance(offer.distanceKm)}</Text>}
                      {offer.status === "RESERVED" ? (
                        <StatusPill status="positive" label="Reserved" />
                      ) : null}
                    </View>

                    {bharosa[offer.storeId] ? (
                      <BharosaBadge
                        score={bharosa[offer.storeId].score}
                        band={bharosa[offer.storeId].band}
                        onPress={() => setOpenSheet(bharosa[offer.storeId])}
                      />
                    ) : null}

                    <Text weight="bold">{full} of {offer.items.length} fully available</Text>
                    {!!partial.length && <Text variant="bodySm">Partial · {partial.map(i=>i.productName).join(", ")}</Text>}
                    {!!missing.length && <Text variant="bodySm">Missing · {missing.map(i=>i.productName).join(", ")}</Text>}
                    <Text variant="h3">{offer.quotedTotal == null ? "Price confirmed at pickup" : `₹${offer.quotedTotal.toLocaleString("en-IN")} for offered quantities`}</Text>
                    <Button label={showItems ? "Hide items" : "View item breakdown"} variant="ghost" onPress={() => setExpanded(previous => {
                      const next = new Set(previous);
                      if (next.has(offer.merchantOfferId)) next.delete(offer.merchantOfferId);
                      else next.add(offer.merchantOfferId);
                      return next;
                    })}/>
                    {showItems && <View style={styles.offerItems}>
                      {offer.items.map((item) => {
                        const st = offerItemStatus(item.status);
                        const requested = basket.items.find(
                          (bi) => bi.basketItemId === item.basketItemId
                        );
                        return (
                          <View key={item.basketItemId} style={styles.itemRow}>
                            <Text variant="body" style={styles.itemName}>
                              {item.productName}
                            </Text>
                            <View style={styles.offerRight}>
                              {item.availableQuantity != null && requested ? (
                                <Text variant="mono" color={color.status.attention.strong}>
                                  {item.availableQuantity} of {requested.quantity}{" "}
                                  {unitLabel(requested.unit)}
                                </Text>
                              ) : null}
                              <StatusPill status={st.status} label={st.label} dot={false} />
                            </View>
                          </View>
                        );
                      })}
                    </View>}

                    {canReserve ? (
                      <Button
                        label="Reserve at this shop"
                        onPress={() => reserve(offer.merchantOfferId)}
                        loading={reservingId === offer.merchantOfferId}
                        style={styles.reserveBtn}
                      />
                    ) : offer.status === "RESERVED" ? (
                      <Text variant="bodySm" color={color.status.positive.strong}>
                        Reserved here. Your pickup code appears under Orders once
                        the shop is notified.
                      </Text>
                    ) : reservedOffer ? (
                      <Text variant="bodySm" color={color.neutral.inkFaint}>
                        You reserved with {reservedOffer.storeName} instead.
                      </Text>
                    ) : null}
                  </Card>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      <BharosaSheet
        visible={!!openSheet}
        data={openSheet}
        onClose={() => setOpenSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: spacing.xs,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  items: {
    marginTop: spacing.xs,
    gap: 6,
  },
  offerSection: { borderWidth: 0, borderBottomWidth: 1, borderRadius: 0 },
  offerItems: {
    marginTop: spacing.xxs,
    gap: 8,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  itemName: {
    flex: 1,
  },
  offerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sectionTitle: {
    marginTop: spacing.md,
  },
  reserveBtn: {
    marginTop: spacing.sm,
  },
  loader: {
    marginTop: spacing.xxl,
  },
});
