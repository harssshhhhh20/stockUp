import React, { createContext, useCallback, useContext, useEffect, useRef } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { NotificationApi, OrderApi, ReservationApi } from "../api/endpoints";
import type { OrderDetail } from "../api/types";
import { confirmationFeedback } from "../lib/interactionFeedback";
import { useReceiptOverlay } from "./ReceiptOverlay";

type Ledger = { cursor: number; pending: string[]; presented: string[] };
const refreshInterval = 5000;
const Context = createContext<(id: string) => void>(() => {});

export function usePickupCompletion() {
  return useContext(Context);
}

export function PickupCompletionReceipts({ account, onRate, children }: React.PropsWithChildren<{
  account?: string;
  onRate: (order: OrderDetail) => void;
}>) {
  const { open, openNow } = useReceiptOverlay();
  const overlayOpen = useRef(openNow);
  overlayOpen.current = openNow;
  const observed = useRef(new Set<string>());
  const refreshNow = useRef<() => void>(() => {});
  const observe = useCallback((id: string) => {
    observed.current.add(id);
    refreshNow.current();
  }, []);

  useEffect(() => {
    if (!account) {
      observed.current.clear();
      return;
    }
    const key = `stockup.pickupReceipts.${account}`;
    const freshLedger: Ledger = { cursor: Date.now(), pending: [], presented: [] };
    let ledger: Ledger | undefined;
    let live = true;
    let busy = false;
    const inForeground = () => AppState.currentState === "active" || AppState.currentState == null;

    async function save(next: Ledger) {
      await AsyncStorage.setItem(key, JSON.stringify(next));
      ledger = next;
    }

    async function refresh() {
      if (!live || busy || !inForeground()) return;
      busy = true;
      try {
        if (!ledger) {
          const raw = await AsyncStorage.getItem(key);
          if (raw) ledger = JSON.parse(raw) as Ledger;
          if (!ledger) await save(freshLedger);
        }
        if (!live || !ledger) return;
        const checkpoint = ledger;
        const presented = new Set(checkpoint.presented);
        const pending = new Set([...checkpoint.pending, ...observed.current]);
        let cursor = checkpoint.cursor;
        let page = 0;
        // Catch up from the persisted checkpoint. Older notifications are
        // history, while pending IDs survive an offline or incomplete read.
        try {
          let finished = false;
          while (live && !finished) {
            const feed = await NotificationApi.list(page++);
            for (const item of feed.content) {
              const timestamp = Date.parse(item.createdAt);
              if (timestamp < checkpoint.cursor) { finished = true; break; }
              if (!Number.isFinite(timestamp)) continue;
              cursor = Math.max(cursor, timestamp);
              if (item.type === "RESERVATION_COMPLETED" && item.referenceId) pending.add(item.referenceId);
            }
            finished = finished || page >= feed.totalPages || !feed.content.length;
          }
        } catch {
          // A pickup already observed by status refresh can still be verified.
          cursor = checkpoint.cursor;
        }
        if (!live) return;
        for (const id of presented) pending.delete(id);
        if (cursor !== checkpoint.cursor || pending.size !== checkpoint.pending.length
          || checkpoint.pending.some(id => !pending.has(id))) {
          await save({ cursor, pending: [...pending], presented: checkpoint.presented });
        }
        for (const id of observed.current) {
          if (pending.has(id) || presented.has(id)) observed.current.delete(id);
        }
        if (!live || !inForeground() || overlayOpen.current) return;

        for (const id of pending) {
          try {
            const reservation = await ReservationApi.detail(id);
            if (!live || !inForeground()) return;
            if (reservation.status === "ACTIVE" || reservation.status === "PENDING_NOTIFICATION") continue;
            if (reservation.id !== id || reservation.customerId !== account || reservation.status !== "COMPLETED") {
              pending.delete(id);
              await save({ cursor, pending: [...pending], presented: checkpoint.presented });
              continue;
            }
            const detail = await OrderApi.detail(id);
            if (!live || !inForeground()) return;
            if (detail.reservationId !== id || detail.status !== "COMPLETED"
              || !detail.timeline.some(event => event.eventType === "HANDOVER_COMPLETED")) continue;

            let persisted: Promise<void> | undefined;
            const opened = open({ rows: [reservation], index: 0, detail, confirmed: true, onRate }, () => {
              persisted = save({ cursor, pending: [...pending].filter(candidate => candidate !== id),
                presented: [...checkpoint.presented, id] });
              return persisted.then(() => {
                if (live && inForeground()) confirmationFeedback();
              });
            });
            if (opened) await persisted;
            return;
          } catch {
            // Keep the candidate for the next successful status refresh.
          }
        }
      } catch {
        // Do not present unless the completion can be durably deduplicated.
      } finally {
        busy = false;
      }
    }

    refreshNow.current = () => { void refresh(); };
    const timer = setInterval(refresh, refreshInterval);
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void refresh();
    });
    void refresh();
    return () => {
      live = false;
      observed.current.clear();
      refreshNow.current = () => {};
      listener.remove();
      clearInterval(timer);
    };
  }, [account, onRate, open]);

  return <Context.Provider value={observe}>{children}</Context.Provider>;
}
