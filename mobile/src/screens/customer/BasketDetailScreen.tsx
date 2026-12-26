import { ContentSkeleton } from "../../components/ContentSkeleton";
import { FadeIn } from "../../components/Motion";
import { animateLayout, useMotionEnabled } from "../../theme/motion";
import Svg, { Path } from "react-native-svg";
import { CustomerIcon } from "../../components/CustomerUI";
import { TabIcon } from "../../components/TabIcon";
import { openDirections } from "../../lib/directions";
import { selectionFeedback } from "../../lib/interactionFeedback";
import { ReservationSignalHost } from "../../components/ReservationSignal";
import { useReceiptOverlay } from "../../components/ReceiptOverlay";
import { usePickupCompletion } from "../../components/PickupCompletionReceipts";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { StatusPill } from "../../components/StatusPill";
import { LiveTimer } from "../../components/LiveTimer";
import { EmptyState } from "../../components/EmptyState";
import { useToast } from "../../components/Toast";
import { BasketApi, BharosaApi, FeedbackApi, MerchantOfferApi, OrderApi, ReservationApi } from "../../api/endpoints";
import { BasketDetails, BharosaResponse, MerchantOfferSummary, OrderDetail, Reservation } from "../../api/types";
import { BharosaBadge } from "../../components/BharosaBadge";
import { BharosaSheet } from "../../components/BharosaSheet";
import { basketStatus, offerItemStatus, reservationStatus } from "../../theme/statusMap";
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
  const observeCompletion = usePickupCompletion();
  const focused = useIsFocused();
  const { basketId } = route.params as { basketId: string };
  const toast = useToast();

  const [basket, setBasket] = useState<BasketDetails | null>(null);
  const [offers, setOffers] = useState<MerchantOfferSummary[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reservingId, setReservingId] = useState<string | null>(null);
  const [reservation, setReservation] = useState<Reservation>();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [reservationError, setReservationError] = useState(false);
  const [pickupRefresh, setPickupRefresh] = useState(0);
  const [stars, setStars] = useState(0);
  const [rating, setRating] = useState(false);
  const submitting = React.useRef(false);
  const [watchConfirmation, setWatchConfirmation] = useState(false);
  const [signalDismissed, setSignalDismissed] = useState(false);
  // Trust, keyed by store, so each reply can carry its own reputation.
  const [bharosa, setBharosa] = useState<Record<string, BharosaResponse>>({});
  const [openSheet, setOpenSheet] = useState<BharosaResponse | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const requestId = React.useRef(0);
  const reserving = React.useRef(false);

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

  const pending = reservation?.status === "PENDING_NOTIFICATION";
  const reservationId = reservation?.id;
  const hasReservation = basket?.status === "RESERVED"
    || offers?.some(offer => offer.status === "RESERVED");
  const reservationPending = reservation?.status === "PENDING_NOTIFICATION" || reservation?.status === "ACTIVE";
  const terminal = reservation != null && reservation.status !== "ACTIVE" && reservation.status !== "PENDING_NOTIFICATION";

  useFocusEffect(useCallback(() => {
    if ((!reservationId && !hasReservation) || watchConfirmation || openNow) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let currentId = reservationId;
    async function refreshReservation() {
      try {
        let current: Reservation | undefined;
        if (currentId) {
          current = await ReservationApi.detail(currentId);
        } else {
          let page = 0;
          while (active) {
            const result = await ReservationApi.list(null, page++);
            current = result.content.find(row => row.basketId === basketId &&
              (row.status === "PENDING_NOTIFICATION" || row.status === "ACTIVE" || row.status === "COMPLETED"));
            if (current || page >= result.totalPages) break;
          }
        }
        if (!active) return;
        if (!current) {
          setReservationError(true);
          return;
        }
        currentId = current.id;
        setReservation(current);
        if (current.status === "COMPLETED") {
          const detail = await OrderApi.detail(current.id);
          if (active) setOrder(detail);
        }
        if (active) setReservationError(false);
        if (current.status !== "ACTIVE" && current.status !== "PENDING_NOTIFICATION") {
          if (reservationPending && current.status === "COMPLETED") observeCompletion(current.id);
          if (reservationPending && current.status !== "COMPLETED") void load();
          return;
        }
      } catch {
        if (active) setReservationError(true);
      }
      if (active) timer = setTimeout(refreshReservation, 5000);
    }
    void refreshReservation();
    return () => { active = false; clearTimeout(timer); };
  }, [basketId, hasReservation, load, observeCompletion, openNow, pickupRefresh, reservationId, reservationPending, watchConfirmation]));

  const completed = reservation?.status === "COMPLETED";
  const handover = order?.timeline.find(event => event.eventType === "HANDOVER_COMPLETED");
  const selectedOffer = offers?.find(offer => offer.merchantOfferId === reservation?.merchantOfferId);

  function viewReceipt(pickup: Reservation) {
    let page = 0;
    let hasMore = true;
    const nextPage = async () => {
      while (hasMore) {
        const result = await ReservationApi.list("COMPLETED", page);
        page++;
        hasMore = page < result.totalPages;
        const rows = result.content.filter(row => row.id !== pickup.id);
        if (rows.length) return rows;
      }
      return [];
    };
    open({ rows: [pickup], index: 0, detail: order ?? undefined, nextPage,
      onRate: detail => nav.navigate("RateOrder", { reservationId: detail.reservationId, storeName: detail.storeName }),
    });
  }

  async function submitRating() {
    if (!order?.canRate || !stars || submitting.current) return;
    submitting.current = true;
    setRating(true);
    try {
      const feedback = await FeedbackApi.submit(order.reservationId, { stars });
      setOrder(previous => previous?.reservationId === order.reservationId ? { ...previous, feedback, canRate: false } : previous);
    } catch (error) {
      toast(error instanceof ApiError ? error.message : "Couldn’t save your rating.", "urgent");
    } finally {
      submitting.current = false;
      setRating(false);
    }
  }

  const timeLeft = useCountdown(watchConfirmation && pending ? reservation?.cancellableUntil : null);
  const cancellationOpen = timeLeft != null && timeLeft > 0;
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
          if (current.status === "COMPLETED") observeCompletion(current.id);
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
  }, [focused, watchConfirmation, reservation, pending, load, observeCompletion, toast]);

  useEffect(() => {
    if (!focused || !watchConfirmation || !reservation || pending) return;
    setWatchConfirmation(false);
    void load();
  }, [focused, watchConfirmation, reservation, pending, load]);

  async function reserve(offerId: string) {
    if (reserving.current) return;
    reserving.current = true;
    setReservingId(offerId);
    try {
      const res = await ReservationApi.reserve(offerId);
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
      <FadeIn duration={220} style={styles.screen}>
        <AppBar title="Your list" subtitle={basket ? new Date(basket.createdAt).toLocaleString() : undefined} onBack={() => nav.goBack()} />
        <ScrollView
          scrollEnabled={!openNow && !reservingId && !(watchConfirmation && pending && !signalDismissed)}
          contentContainerStyle={[styles.content, contentWidth.column]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setPickupRefresh(value => value + 1);
                setRefreshing(false);
              }}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {loadError && <Card><Text>{loadError}</Text><Button label="Retry" onPress={load} /></Card>}
          {!basket ? (loadError ? null :
            <><ContentSkeleton label="Loading list status" height={92} /><ContentSkeleton label="Loading items" lines={4} /></>
          ) : (
            <>
              {hasReservation && !reservation && !reservationError && <ContentSkeleton label="Loading pickup status" height={92} />}
              {reservationError && <View style={styles.panel}>
                <Text variant="bodySm" accessibilityLiveRegion="polite">Couldn’t refresh pickup details.</Text>
                <Button label="Retry pickup details" variant="secondary" onPress={() => setPickupRefresh(value => value + 1)} />
              </View>}
              {reservation && <FadeIn key={reservation.status} duration={250} fromScale={0.98}>
                <View style={styles.banner}>
                  <View style={styles.icon}>{completed ? <CustomerIcon name="check" tint={color.status.positive.strong} /> : <TabIcon route="Orders" color={color.neutral.ink} focused />}</View>
                  <View style={styles.itemName}>
                    <Text variant="h2" accessibilityRole="header">{completed ? "Successfully collected" : terminal ? reservationStatus(reservation.status).label : "Reserved"}</Text>
                    <Text variant="bodySm">{completed ? "Your shopping trip is complete." : pending
                      ? "Waiting for the shop to be notified." : terminal ? "This pickup is no longer active." : "Your items are reserved for pickup."}</Text>
                    {handover && completed && <Text variant="caption">{new Date(handover.occurredAt).toLocaleString()}</Text>}
                  </View>
                </View>
              </FadeIn>}
              <View style={styles.panel}>
                <Text variant="h2" accessibilityRole="header">{completed ? "Items collected" : "Items requested"}{!completed ? ` · ${basket.items.length}` : order?.receiptLines ? ` · ${order.receiptLines.length}` : ""}</Text>
                {!reservation && !hasReservation && <View style={styles.rowBetween}>
                  {s && <StatusPill status={s.status} label={s.label} />}
                  {live && <LiveTimer expiresAt={basket.expiresAt} label="open" />}
                </View>}
                {completed ? order ? (order.receiptLines?.length ? order.receiptLines.map((item, index) => (
                  <View key={index} style={styles.itemRow}>
                    <Text style={styles.itemName}>{item.itemName}</Text>
                    <Text variant="bodySm">{item.quantity} {item.unit}</Text>
                    <CustomerIcon name="check" size={16} tint={color.status.positive.strong} />
                  </View>
                )) : (order.reservedItems ?? []).map((item, index) => (
                  <Text key={index} style={styles.itemRow}>{item}</Text>
                ))) : <ContentSkeleton label="Loading confirmed items" />
                  : basket.items.map(item => <View key={item.basketItemId} style={styles.itemRow}>
                    <View style={styles.itemName}>
                      <Text weight="semibold">{item.productName}</Text>
                      {item.notes && <Text variant="bodySm" color={color.neutral.inkMuted}>{item.notes}</Text>}
                      {selectedOffer?.items.filter(line => line.basketItemId === item.basketItemId).map(line => {
                        const status = offerItemStatus(line.status);
                        return <Text key={line.basketItemId} variant="caption">{status.label}{line.status === "PARTIAL" && line.availableQuantity != null ? ` · ${line.availableQuantity} ${unitLabel(item.unit)} confirmed` : ""}</Text>;
                      })}
                    </View>
                    <Text variant="bodySm">{item.quantity} {item.unit}</Text>
                    <CustomerIcon name="check" size={16} tint={color.status.positive.strong} />
                  </View>)}
              </View>

              {reservation?.status === "ACTIVE" && <View style={styles.panel}>
                <Text variant="h2">Pickup information</Text>
                {reservation.expiresAt && <View style={styles.rowBetween}>
                  <Text variant="bodySm">Collect by {new Date(reservation.expiresAt).toLocaleString()}</Text>
                  <LiveTimer expiresAt={reservation.expiresAt} />
                </View>}
                <Text variant="bodySm">Price confirmed at pickup</Text>
                <Button label={reservation.otp ? "Show pickup code" : "View reservation"} variant="basket" onPress={() => manage(reservation)} />
                {(!!reservation.storeAddress?.trim() || (Number.isFinite(reservation.storeLatitude) && Number.isFinite(reservation.storeLongitude))) &&
                  <Button label="Get directions" variant="secondary" onPress={async () => {
                    if (!await openDirections({ name: reservation.storeName, address: reservation.storeAddress, latitude: reservation.storeLatitude, longitude: reservation.storeLongitude })) toast("Couldn’t open directions.", "urgent");
                  }} />}
              </View>}
              {pending && reservation && (!watchConfirmation || signalDismissed) && <Button label="View reservation" variant="secondary" onPress={() => manage(reservation)} />}
              {completed && reservation && <View style={styles.panel}>
                <View style={styles.rowBetween}>
                  <View style={styles.offerHeader}><TabIcon route="Shops" focused={false} color={color.neutral.ink} /><Text variant="h2">Collected from</Text></View>
                  {handover && <StatusPill status="positive" label="OTP verified" />}
                </View>
                <Text weight="semibold">{reservation.storeName}</Text>
                {selectedOffer && Number.isFinite(selectedOffer.distanceKm) && <Text variant="bodySm">{formatShopDistance(selectedOffer.distanceKm)}</Text>}
                {bharosa[reservation.storeId] && <BharosaBadge score={bharosa[reservation.storeId].score} band={bharosa[reservation.storeId].band}
                  onPress={() => setOpenSheet(bharosa[reservation.storeId])} />}
                {order?.receiptLines && <Text variant="bodySm">{order.receiptLines.length} confirmed items</Text>}
                <Button label="View receipt" icon={<CustomerIcon name="receipt" tint={color.neutral.ink} />} variant="basket" onPress={() => viewReceipt(reservation)} />
              </View>}
              {completed && order && (order.canRate || order.feedback) && <View style={styles.panel}>
                <Text variant="h2">How was your experience?</Text>
                <Text variant="bodySm">{order.feedback ? `You rated this pickup ${order.feedback.stars} out of 5.` : "Rate your pickup to share feedback about the shop."}</Text>
                {!order.feedback && <>
                  <View style={styles.stars}>{[1, 2, 3, 4, 5].map(value => (
                    <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${value} out of 5 stars`}
                      accessibilityState={{ checked: value === stars, disabled: rating }} disabled={rating}
                      onPress={() => { selectionFeedback(); setStars(value); }} style={styles.star}>
                      <FadeIn key={String(value === stars)} from={0} duration={180} fromScale={0.9}>
                        <Svg width={24} height={24} viewBox="0 0 24 24" accessible={false} aria-hidden>
                          <Path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"
                            fill={value <= stars ? color.brand[300] : "none"} stroke={color.neutral.ink} strokeWidth={1.5} strokeLinejoin="round" />
                        </Svg>
                      </FadeIn>
                    </Pressable>
                  ))}</View>
                  <Button label="Submit rating" disabled={!stars || rating} loading={rating} onPress={submitRating} />
                </>}
              </View>}
              <Text variant="h2" style={styles.sectionTitle}>
                {basket.category === "FOOD" ? "Replies from restaurants" : "Replies from shops"}
              </Text>

              {basket.status === "NO_MATCHING_STORES" ? (
                <EmptyState title="No matching shops" body="Try a wider search area for this list." />
              ) : offers === null ? (loadError ? null :
                <ContentSkeleton label="Loading shop replies" lines={4} />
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
                    !reservedOffer && !reservationPending && !completed &&
                    reservingId === null && !watchConfirmation;
                  return (
                    <FadeIn key={offer.merchantOfferId} index={index} duration={250}>
                      <View style={[styles.panel, offer.status === "RESERVED" && styles.selected]}>
                        <View style={styles.offerHeader}>
                          <TabIcon route="Shops" color={color.neutral.ink} focused={false} />
                          <Text variant="h3" style={styles.itemName}>{offer.storeName}</Text>
                        </View>
                        <View style={styles.rowBetween}>
                          {Number.isFinite(offer.distanceKm) && <Text variant="bodySm">{formatShopDistance(offer.distanceKm)}</Text>}
                          {offer.status === "RESERVED" ? (
                            <StatusPill status="positive" label={reservation?.merchantOfferId === offer.merchantOfferId ? reservationStatus(reservation.status).label : "Reserved"} />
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
                          animateLayout(motion, 250);
                          setExpanded(previous => {
                            const next = new Set(previous);
                            if (next.has(offer.merchantOfferId)) next.delete(offer.merchantOfferId);
                            else next.add(offer.merchantOfferId);
                            return next;
                          });
                        }}/>
                        {showItems && <FadeIn duration={250} style={styles.offerItems}>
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
                        </FadeIn>}

                        {canReserve ? (
                          <Button
                            label="Reserve at this shop"
                            onPress={() => reserve(offer.merchantOfferId)}
                            loading={reservingId === offer.merchantOfferId}
                            style={styles.reserveBtn}
                          />
                        ) : null}
                      </View>
                    </FadeIn>
                  );
                })
              )}
              {basket.category === "GROCERY" && <Button label="Use this list again" variant="secondary"
                onPress={() => nav.navigate("CreateBasket", { category: basket.category, repeatItems: basket.items })} />}
            </>
          )}
        </ScrollView>
      </FadeIn>

      <BharosaSheet
        visible={!!openSheet}
        data={openSheet}
        onClose={() => setOpenSheet(null)}
      />
    </ReservationSignalHost>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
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
  panel: { padding: spacing.md, gap: spacing.xs, backgroundColor: color.neutral.surface,
    borderRadius: radius.lg, borderWidth: 1, borderColor: color.neutral.border },
  selected: { borderColor: color.brand[300] },
  banner: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md,
    backgroundColor: color.brand[100], borderRadius: radius.lg },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center",
    backgroundColor: color.brand[300], borderRadius: radius.pill },
  offerHeader: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  stars: { flexDirection: "row", flexWrap: "wrap" },
  star: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  offerItems: {
    marginTop: spacing.xxs,
    gap: 8,
  },
  itemRow: {
    paddingVertical: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.border,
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
});
