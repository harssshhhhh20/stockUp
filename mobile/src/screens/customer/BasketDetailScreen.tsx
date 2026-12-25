import { StockUpBasketLoader } from "../../components/StockUpBasketLoader";
import { FadeIn } from "../../components/Motion";
import { animateLayout, useMotionEnabled } from "../../theme/motion";
import { confirmationFeedback } from "../../lib/interactionFeedback";
import { Receipt } from "../../components/Receipt";
import { ReservationSignalHost } from "../../components/ReservationSignal";
import { useReceiptOverlay } from "../../components/ReceiptOverlay";
import React, { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { StatusPill } from "../../components/StatusPill";
import { LiveTimer } from "../../components/LiveTimer";
import { EmptyState } from "../../components/EmptyState";
import { useToast } from "../../components/Toast";
import { BasketApi, BharosaApi, MerchantOfferApi, OrderApi, ReservationApi } from "../../api/endpoints";
import { BasketDetails, BharosaResponse, MerchantOfferSummary, OrderDetail, Reservation } from "../../api/types";
import { BharosaBadge } from "../../components/BharosaBadge";
import { BharosaSheet } from "../../components/BharosaSheet";
import { basketStatus, offerItemStatus } from "../../theme/statusMap";
import { color, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { ApiError } from "../../api/client";
import { unitLabel } from "../../lib/units";
import { formatShopDistance } from "../../lib/placeAddress";
import { useCountdown } from "../../lib/useCountdown";

export function BasketDetailScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const motion = useMotionEnabled();
  const { open, openNow } = useReceiptOverlay();
  const focused = useIsFocused();
  const { basketId } = route.params as { basketId: string };
  const toast = useToast();

  const [basket, setBasket] = useState<BasketDetails | null>(null);
  const [offers, setOffers] = useState<MerchantOfferSummary[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reservingId, setReservingId] = useState<string | null>(null);
  const [reservation, setReservation] = useState<Reservation>();
  const [receiptDetail, setReceiptDetail] = useState<OrderDetail>();
  const [watchConfirmation, setWatchConfirmation] = useState(false);
  const [signalDismissed, setSignalDismissed] = useState(false);
  // Trust, keyed by store, so each reply can carry its own reputation.
  const [bharosa, setBharosa] = useState<Record<string, BharosaResponse>>({});
  const [openSheet, setOpenSheet] = useState<BharosaResponse | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const requestId = React.useRef(0);
  const reserving = React.useRef(false);
  const shownConfirmation = React.useRef<string | null>(null);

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
      if (!receivingReplies || openNow || watchConfirmation) return;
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
    }, [receivingReplies, load, openNow, watchConfirmation])
  );

  const manage = useCallback((result: Reservation, promptCancel = false) => {
    setWatchConfirmation(false);
    nav.navigate("ReservationDetail", { reservationId: result.id, initialReservation: result, promptCancel });
  }, [nav]);

  const viewReceipt = useCallback((pickup: Reservation, confirmed = false) => open({
    rows: [pickup], index: 0, confirmed,
    detail: receiptDetail && pickup.status === "ACTIVE"
      ? { ...receiptDetail, status: "ACTIVE", canRate: false }
      : undefined,
    onPickup: manage,
    onRate: (order) => nav.navigate("RateOrder", { reservationId: order.reservationId, storeName: order.storeName }),
  }), [open, receiptDetail, manage, nav]);

  const pending = reservation?.status === "PENDING_NOTIFICATION";
  const timeLeft = useCountdown(watchConfirmation && pending ? reservation?.cancellableUntil : null);
  const cancellationOpen = timeLeft != null && timeLeft > 0;
  const id = reservation?.id;
  useEffect(() => {
    if (!watchConfirmation || !id) return;
    let live = true;
    OrderApi.detail(id).then((detail) => { if (live) setReceiptDetail(detail); }).catch(() => {});
    return () => { live = false; };
  }, [id, watchConfirmation]);

  useEffect(() => {
    if (!focused || !watchConfirmation || !reservation || !pending) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const refresh = async () => {
      attempts++;
      try {
        const current = await ReservationApi.detail(reservation.id);
        if (disposed) return;
        if (current.status !== "PENDING_NOTIFICATION") {
          setReservation(current);
          return;
        }
      } catch {
        if (disposed) return;
      }
      if (attempts < 8) timer = setTimeout(refresh, 1500);
      else {
        setWatchConfirmation(false);
        toast("Open your pickup to check its status.", "info");
        void load();
      }
    };
    const due = Date.parse(reservation.cancellableUntil ?? "");
    timer = setTimeout(refresh, Number.isFinite(due) ? Math.max(0, due - Date.now()) : 0);
    return () => { disposed = true; clearTimeout(timer); };
  }, [focused, watchConfirmation, reservation, pending, load, toast]);

  useEffect(() => {
    if (!focused || !watchConfirmation || !reservation || pending) return;
    setWatchConfirmation(false);
    if (reservation.status !== "ACTIVE" && reservation.status !== "COMPLETED") {
      void load();
      return;
    }
    if (shownConfirmation.current === reservation.id) return;
    shownConfirmation.current = reservation.id;
    confirmationFeedback();
    viewReceipt(reservation, true);
  }, [focused, watchConfirmation, reservation, pending, load, viewReceipt]);

  async function reserve(offerId: string) {
    if (reserving.current) return;
    reserving.current = true;
    setReservingId(offerId);
    try {
      const res = await ReservationApi.reserve(offerId);
      setReceiptDetail(undefined);
      setReservation(res);
      setSignalDismissed(false);
      setWatchConfirmation(true);
      void load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't reserve", "urgent");
    } finally {
      reserving.current = false;
      setReservingId(null);
    }
  }

  // Once any reply is reserved, every other shop's button goes away with it —
  // you can only collect this list from one place.
  const reservedOffer = (offers ?? []).find((o) => o.status === "RESERVED") ?? null;

  const s = basket ? basketStatus(basket.status) : null;
  const live = basket?.status === "ACTIVE" || basket?.status === "PENDING_BROADCAST";

  return (
    <ReservationSignalHost signal={focused && reservingId ? {} :
      focused && watchConfirmation && pending && reservation && !signalDismissed ? {
        shopName: reservation.storeName,
        cancelUntil: cancellationOpen ? reservation.cancellableUntil ?? undefined : undefined,
        onView: () => setSignalDismissed(true),
        onCancel: cancellationOpen ? () => manage(reservation, true) : undefined,
      } : undefined}>
      <AppBar title="Your list" onBack={() => nav.goBack()} />
      <ScrollView
        scrollEnabled={!openNow && !reservingId && !(watchConfirmation && pending && !signalDismissed)}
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
          <StockUpBasketLoader size="section" label="Loading your list" />
        ) : (
          <>
            <Receipt title="Items requested">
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
            </Receipt>

            {basket.category === "GROCERY" && <Button label="Use this list again" variant="secondary" onPress={() => nav.navigate("CreateBasket", { category: basket.category, repeatItems: basket.items })} />}
            <Text variant="h2" style={styles.sectionTitle}>
              {basket.category === "FOOD" ? "Replies from restaurants" : "Replies from shops"}
            </Text>

            {basket.status === "NO_MATCHING_STORES" ? (
              <EmptyState title="No matching shops" body="Try a wider search area for this list." />
            ) : offers === null ? (loadError ? null :
              <StockUpBasketLoader size="section" label="Loading shop replies" />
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
              offers.map((offer, index) => {
                const full = offer.items.filter(i=>i.status === "AVAILABLE").length;
                const partial = offer.items.filter(i=>i.status === "PARTIAL");
                const missing = offer.items.filter(i=>i.status === "NOT_AVAILABLE");
                const showItems = expanded.has(offer.merchantOfferId);
                const canReserve =
                  offer.status === "SUBMITTED" &&
                  offer.items.some((item) => item.status !== "NOT_AVAILABLE") &&
                  basket.status === "ACTIVE" &&
                  !reservedOffer &&
                  reservingId === null && !watchConfirmation;
                return (
                  <FadeIn key={offer.merchantOfferId} index={index}>
                    <Receipt title={offer.storeName} style={styles.offerSection}>
                      <View style={styles.rowBetween}>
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
                      <Button label={showItems ? "Hide items" : "View item breakdown"} variant="ghost" onPress={() => {
                        animateLayout(motion);
                        setExpanded(previous => {
                          const next = new Set(previous);
                          if (next.has(offer.merchantOfferId)) next.delete(offer.merchantOfferId);
                          else next.add(offer.merchantOfferId);
                          return next;
                        });
                      }}/>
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
                      ) : offer.status === "RESERVED" && reservation?.merchantOfferId === offer.merchantOfferId ? (
                        <Button label={reservation.status === "ACTIVE" ? "View receipt" : "View pickup"} variant="secondary"
                          onPress={() => reservation.status === "ACTIVE" ? viewReceipt(reservation) : manage(reservation)} />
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
                    </Receipt>
                  </FadeIn>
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
    </ReservationSignalHost>
  );
}

const styles = StyleSheet.create({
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
  offerSection: { paddingBottom: spacing.lg },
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
    flexWrap: "wrap",
    flexShrink: 1,
    justifyContent: "flex-end",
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
