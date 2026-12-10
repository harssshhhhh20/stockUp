import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { AppBar } from "../../components/AppBar";
import { Card } from "../../components/Card";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { LiveTimer } from "../../components/LiveTimer";
import { useToast } from "../../components/Toast";
import { BroadcastApi, MerchantOfferApi } from "../../api/endpoints";
import { BroadcastRecipientSummary, MerchantOfferItemStatus } from "../../api/types";
import { color, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { ApiError } from "../../api/client";
import { useAuth } from "../../state/AuthContext";
import { unitLabel } from "../../lib/units";

type Answer = { status: MerchantOfferItemStatus | null; availableQuantity: string };

type Choice = { key: MerchantOfferItemStatus; label: string; tone: "positive" | "attention" | "urgent" };

const SHOP_CHOICES: Choice[] = [
  { key: "AVAILABLE", label: "Have it", tone: "positive" },
  { key: "PARTIAL", label: "Some", tone: "attention" },
  { key: "NOT_AVAILABLE", label: "None", tone: "urgent" },
];

// A kitchen doesn't "have" a dish in stock; it can or can't make it.
const KITCHEN_CHOICES: Choice[] = [
  { key: "AVAILABLE", label: "Can make", tone: "positive" },
  { key: "PARTIAL", label: "Fewer", tone: "attention" },
  { key: "NOT_AVAILABLE", label: "Can't", tone: "urgent" },
];

export function RespondToRequestScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { recipientId } = route.params as { recipientId: string };
  const toast = useToast();
  const { store } = useAuth();
  const kitchen = store?.businessType === "RESTAURANT";
  const CHOICES = kitchen ? KITCHEN_CHOICES : SHOP_CHOICES;

  const [request, setRequest] = useState<BroadcastRecipientSummary | null>(null);
  const [quote, setQuote] = useState("");
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setRequest(null);
    try {
      const all = await BroadcastApi.mine();
      const found = all.find((r) => r.broadcastRecipientId === recipientId);
      if (!found) {
        setError("This request is no longer available.");
        return;
      }
      if (found.status === "PENDING") await BroadcastApi.markViewed(recipientId);
      setAnswers(Object.fromEntries(found.items.map((item) => [
        item.basketItemId, { status: null, availableQuantity: "" },
      ])));
      setRequest(found);
    } catch {
      setError("Couldn’t load this request. Please try again.");
    }
  }, [recipientId]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit() {
    if (!request) return;
    setSubmitting(true);
    setError(null);
    try {
      await MerchantOfferApi.submit({
        quotedTotal: quote.trim() ? Number(quote) : undefined,
        broadcastRecipientId: recipientId,
        responses: request.items.map((item) => {
          const a = answers[item.basketItemId];
          if (!a.status) throw new Error("Answer every item.");
          return a.status === "PARTIAL"
            ? {
                basketItemId: item.basketItemId,
                status: a.status,
                availableQuantity: Number(a.availableQuantity),
              }
            : { basketItemId: item.basketItemId, status: a.status };
        }),
      });
      toast("Reply sent to the customer 🎉", "positive");
      nav.goBack();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't send your reply.");
      setSubmitting(false);
    }
  }

  const partialsValid = request
    ? request.items.every((item) => {
        const a = answers[item.basketItemId];
        if (!a?.status) return false;
        if (a.status !== "PARTIAL") return true;
        const q = Number(a.availableQuantity);
        return q > 0 && q <= item.quantity;
      })
    : false;

  return (
    <View style={styles.flex}>
      <AppBar
        title={kitchen ? "What can you make?" : "What can you supply?"}
        subtitle={kitchen ? "Tap for each dish, then send" : "Tap for each item, then send"}
        onBack={() => nav.goBack()}
      />
      <ScrollView contentContainerStyle={[styles.content, contentWidth.column]} showsVerticalScrollIndicator={false}>
        {!request && error ? (
          <Card><Text>{error}</Text><Button label="Retry" onPress={load} /><Button label="Back to requests" variant="secondary" onPress={() => nav.goBack()} /></Card>
        ) : !request ? (
          <ActivityIndicator style={styles.loader} color={color.brand[500]} />
        ) : (
          <>
            <View style={styles.timerRow}>
              <LiveTimer expiresAt={request.basketExpiresAt} label="closes in" />
            </View>

            <Button label="All available" variant="secondary" onPress={()=>setAnswers(Object.fromEntries(request.items.map(i=>[i.basketItemId,{status:"AVAILABLE",availableQuantity:""}])))}/>
            {request.items.map((item) => {
              const a = answers[item.basketItemId];
              if (!a) return null;
              return (
                <Card key={item.basketItemId}>
                  <View style={styles.itemHead}>
                    <Text variant="h3" style={styles.itemName}>
                      {item.productName}
                    </Text>
                    <Text variant="mono" color={color.neutral.inkMuted}>
                      {item.quantity} {unitLabel(item.unit)}
                    </Text>
                  </View>
                  {item.brand ? (
                    <Text variant="bodySm" color={color.neutral.inkFaint}>
                      Prefers {item.brand}
                    </Text>
                  ) : null}
                  {/* Cooking instructions on food orders ("less spicy"). */}
                  {item.notes ? (
                    <Text variant="bodySm" color={color.status.attention.strong}>
                      “{item.notes}”
                    </Text>
                  ) : null}

                  <View style={styles.choices}>
                    {CHOICES.map((c) => {
                      const active = a.status === c.key;
                      const tone = color.status[c.tone];
                      return (
                        <Pressable
                          key={c.key}
                          onPress={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [item.basketItemId]: { ...prev[item.basketItemId], status: c.key },
                            }))
                          }
                          style={[
                            styles.choice,
                            active && { backgroundColor: tone.base, borderColor: tone.base },
                          ]}
                        >
                          <Text
                            variant="bodySm"
                            weight="bold"
                            color={active ? "#fff" : color.neutral.inkMuted}
                          >
                            {c.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {a.status === "PARTIAL" ? (
                    <View style={styles.partialRow}>
                      <Text variant="bodySm" color={color.neutral.inkMuted}>
                        How many can you give?
                      </Text>
                      <View style={styles.partialField}>
                        <TextField
                          placeholder="0"
                          value={a.availableQuantity}
                          keyboardType="decimal-pad"
                          onChangeText={(t) =>
                            setAnswers((prev) => ({
                              ...prev,
                              [item.basketItemId]: {
                                ...prev[item.basketItemId],
                                availableQuantity: t.replace(/[^0-9.]/g, ""),
                              },
                            }))
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </Card>
              );
            })}

            <TextField label="Total for offered quantities (₹, optional)" placeholder="e.g. 180" value={quote} onChangeText={setQuote} keyboardType="decimal-pad"/>
            <Text weight="semibold">{Object.values(answers).filter(a=>a.status==="AVAILABLE").length} available · {Object.values(answers).filter(a=>a.status==="PARTIAL").length} partial · {Object.values(answers).filter(a=>a.status==="NOT_AVAILABLE").length} unavailable</Text>
            {error ? (
              <Text variant="bodySm" color={color.status.urgent.strong}>
                {error}
              </Text>
            ) : null}

            <Button
              label="Send my reply"
              onPress={submit}
              loading={submitting}
              disabled={!partialsValid || (!!quote && !/^\d{1,8}(\.\d{1,2})?$/.test(quote))}
            />
            <Text variant="bodySm" color={color.neutral.inkFaint} style={styles.footnote}>
              Replying quickly raises your Bharosa Score.
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: color.neutral.background },
  content: {
    padding: spacing.lg,
    paddingTop: 0,
    gap: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  timerRow: {
    marginBottom: spacing.xxs,
  },
  itemHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  itemName: { flex: 1 },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  choice: {
    flex: 1,
    minHeight: 48,
    minWidth: 70,
    paddingHorizontal: 4,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: color.neutral.border,
    backgroundColor: color.neutral.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  partialRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  partialField: { width: 100 },
  footnote: { textAlign: "center" },
  loader: { marginTop: spacing.xxl },
});
