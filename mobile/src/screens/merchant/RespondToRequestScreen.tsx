import { ContentSkeleton } from "../../components/ContentSkeleton";
import { FadeIn } from "../../components/Motion";
import { QuantityStepper } from "../../components/QuantityStepper";
import { animateLayout, useMotionEnabled } from "../../theme/motion";
import { selectionFeedback } from "../../lib/interactionFeedback";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBar } from "../../components/AppBar";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { TextField } from "../../components/TextField";
import { LiveTimer } from "../../components/LiveTimer";
import { useToast } from "../../components/Toast";
import { BroadcastApi, MerchantOfferApi } from "../../api/endpoints";
import type { BroadcastRecipientSummary, MerchantOfferItemStatus } from "../../api/types";
import { color, frost, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";
import { ApiError } from "../../api/client";
import { unitLabel } from "../../lib/units";
import { useCountdown } from "../../lib/useCountdown";

type Answer = { status: MerchantOfferItemStatus; availableQuantity?: string };

const choices = [
  { key: "AVAILABLE", label: "Available", tone: "positive" },
  { key: "PARTIAL", label: "Partial", tone: "attention" },
  { key: "NOT_AVAILABLE", label: "Not available", tone: "urgent" },
] as const;

export function RespondToRequestScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { recipientId } = route.params as { recipientId: string };
  const toast = useToast();
  const motion = useMotionEnabled();
  const insets = useSafeAreaInsets();
  const [request, setRequest] = useState<BroadcastRecipientSummary | null>(null);
  const [quote, setQuote] = useState("");
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setRequest(null);
    try {
      const all = await BroadcastApi.mine();
      const found = all.find(item => item.broadcastRecipientId === recipientId);
      if (!found) {
        setError("This request is no longer available.");
        return;
      }
      if (found.status === "PENDING") await BroadcastApi.markViewed(recipientId);
      setAnswers({});
      setRequest(found);
    } catch {
      setError("Couldn’t load this request. Please try again.");
    }
  }, [recipientId]);
  useEffect(() => { void load(); }, [load]);

  const remaining = useCountdown(request?.basketExpiresAt);
  const closed = request?.status === "EXPIRED" || request?.status === "RESPONDED" ||
    (remaining != null && remaining <= 0);
  const answered = request?.items.filter(item => answers[item.basketItemId]).length ?? 0;
  const allAvailable = !!request?.items.length && request.items.every(item => answers[item.basketItemId]?.status === "AVAILABLE");
  const validQuote = !quote || /^\d{1,8}(\.\d{1,2})?$/.test(quote);
  const valid = !!request?.items.length && request.items.every(item => {
    const answer = answers[item.basketItemId];
    if (!answer) return false;
    if (answer.status !== "PARTIAL") return true;
    const quantity = Number(answer.availableQuantity);
    return quantity > 0 && quantity <= item.quantity;
  }) && validQuote;

  function acceptAll() {
    if (!request || closed || submitting) return;
    setAnswers(Object.fromEntries(request.items.map(item => [item.basketItemId, { status: "AVAILABLE" }])));
    setError(null);
  }

  async function submit() {
    if (!request || !valid || closed || submitLock.current || Date.parse(request.basketExpiresAt) <= Date.now()) return;
    submitLock.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await MerchantOfferApi.submit({
        quotedTotal: quote ? Number(quote) : undefined,
        broadcastRecipientId: recipientId,
        responses: request.items.map(item => {
          const answer = answers[item.basketItemId];
          return answer.status === "PARTIAL"
            ? { basketItemId: item.basketItemId, status: answer.status, availableQuantity: Number(answer.availableQuantity) }
            : { basketItemId: item.basketItemId, status: answer.status };
        }),
      });
      toast("Reply sent to the customer", "positive");
      nav.goBack();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn’t send your reply. Try again.");
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.screen}>
      <AppBar dark title="Reply to request" subtitle={`Request ${recipientId.slice(0, 8)}`} onBack={() => nav.goBack()} />
      {request && (
        <View style={[contentWidth.column, styles.summary]}>
          <View style={styles.summaryCopy}>
            <Text variant="h3">{request.items.length} {request.items.length === 1 ? "item" : "items"} requested</Text>
            {request.status === "RESPONDED" ? <Text variant="bodySm">Reply already sent</Text> : <LiveTimer expiresAt={request.basketExpiresAt} />}
          </View>
          <Button label="Accept all" fullWidth={false} onPress={acceptAll} disabled={closed || submitting || allAvailable} />
        </View>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[contentWidth.column, styles.content]}>
        {!request && (error ? <EmptyState title={error} action={<Button label="Retry" onPress={load} />} />
          : <ContentSkeleton label="Loading request" lines={4} height={142} />)}
        {request?.items.map((item, index) => {
          const answer = answers[item.basketItemId];
          return (
            <View key={item.basketItemId} style={styles.item}>
              <View style={styles.itemHeading}>
                <Text variant="h3" style={styles.itemName}>{item.productName}</Text>
                <Text variant="mono" color={color.neutral.inkMuted}>{item.quantity} {unitLabel(item.unit)}</Text>
              </View>
              {item.brand && <Text variant="bodySm" color={color.neutral.inkMuted}>Prefers {item.brand}</Text>}
              {item.notes && <Text variant="bodySm" color={color.neutral.inkMuted}>{item.notes}</Text>}
              <View style={styles.choices}>
                {choices.map(choice => {
                  const selected = answer?.status === choice.key;
                  const tone = color.status[choice.tone];
                  return <Pressable key={choice.key} accessibilityRole="button"
                    accessibilityLabel={`${choice.label}, ${item.productName}`}
                    accessibilityState={{ selected, disabled: closed || submitting }} disabled={closed || submitting}
                    onPress={() => {
                      if (!selected) { selectionFeedback(); animateLayout(motion, 220); }
                      setAnswers(previous => ({
                        ...previous,
                        [item.basketItemId]: { ...previous[item.basketItemId], status: choice.key },
                      }));
                    }}
                    style={[styles.choice, selected && { backgroundColor: tone.soft, borderColor: tone.strong }]}>
                    <Text variant="bodySm" weight={selected ? "bold" : "semibold"} style={styles.choiceText}
                      color={selected ? tone.strong : color.neutral.ink}>{choice.label}</Text>
                  </Pressable>;
                })}
              </View>
              {answer?.status === "PARTIAL" && (
                <FadeIn duration={220} style={styles.partial}>
                  <Text variant="bodySm">Available quantity ({unitLabel(item.unit)})</Text>
                  <QuantityStepper value={answer.availableQuantity ?? ""} itemNumber={index + 1} hideLabel compact
                    accessibilityLabel={`Available quantity for ${item.productName}`} max={item.quantity}
                    disabled={closed || submitting} onChange={input => setAnswers(previous => ({
                      ...previous,
                      [item.basketItemId]: { status: "PARTIAL", availableQuantity: input.replace(/[^0-9.]/g, "") },
                    }))} />
                  {!!answer.availableQuantity && !(Number(answer.availableQuantity) > 0 && Number(answer.availableQuantity) <= item.quantity) &&
                    <Text variant="bodySm" color={color.status.urgent.strong}>Enter a quantity above zero and up to {item.quantity}.</Text>}
                </FadeIn>
              )}
            </View>
          );
        })}
        {request && !closed && (
          quoteOpen ? <TextField label="Total for offered quantities (₹, optional)" value={quote} onChangeText={setQuote}
            keyboardType="decimal-pad" editable={!submitting} error={validQuote ? undefined : "Enter an amount with up to two decimal places."} />
            : <Button label="Add an optional quote" variant="ghost" fullWidth={false} onPress={() => setQuoteOpen(true)} />
        )}
      </ScrollView>
      {request && <View style={styles.footer}>
        <View style={[contentWidth.column, styles.footerInner, { paddingBottom: Math.max(insets.bottom, spacing.xs) }]}>
          {error && <Text variant="bodySm" color={color.status.urgent.strong} accessibilityLiveRegion="polite">{error}</Text>}
          <Text variant="bodySm" color={color.neutral.inkMuted}>
            {closed ? "This request is closed." : `${answered} of ${request.items.length} answered`}
          </Text>
          {!closed && <Button label="Submit response" variant="basket" onPress={submit} loading={submitting} disabled={!valid} />}
        </View>
      </View>}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.xs, paddingBottom: spacing.xl },
  summary: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.xs, padding: spacing.md },
  summaryCopy: { flexGrow: 1, flexShrink: 1, minWidth: 132, gap: spacing.xxs },
  item: { gap: spacing.xs, padding: spacing.sm, backgroundColor: frost.header, borderRadius: radius.lg, borderWidth: 1, borderColor: color.neutral.border },
  partial: { gap: spacing.xxs },
  itemHeading: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.xs },
  itemName: { flex: 1, minWidth: 0 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xxs },
  choice: { flexGrow: 1, flexShrink: 1, minWidth: 76, minHeight: 48, paddingHorizontal: spacing.xxs, paddingVertical: spacing.xs, borderWidth: 1, borderColor: color.neutral.borderStrong, borderRadius: radius.sm, justifyContent: "center", alignItems: "center" },
  choiceText: { textAlign: "center" },
  footer: { backgroundColor: frost.header, borderTopWidth: 1, borderTopColor: color.neutral.border },
  footerInner: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, gap: spacing.xxs },
});
