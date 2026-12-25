import React, { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BharosaRing } from "../../components/BharosaRing";
import { Button } from "../../components/Button";
import { CustomerIcon } from "../../components/CustomerUI";
import { ShopperSheet } from "../../components/DiscoveryFilters";
import { FadeIn } from "../../components/Motion";
import { animateLayout, useMotionEnabled } from "../../theme/motion";
import { useShoppingArea } from "../../state/ShoppingArea";
import { TabIcon } from "../../components/TabIcon";
import { Text } from "../../components/Text";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { ApiError } from "../../api/client";
import { OrderApi } from "../../api/endpoints";
import { MerchantStats } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import { color, frost, font, radius, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";

export function ProfileScreen() {
  const { email, profile, merchantProfile, store, signOut, updateProfile, deleteProfile } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { open: openArea } = useShoppingArea();
  const motion = useMotionEnabled();
  const [updated, setUpdated] = useState(false);
  const [panel, setPanel] = useState<"about" | "shop" | "logout" | "delete" | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [showShareText, setShowShareText] = useState(false);
  const isMerchant = !!merchantProfile && !!store;
  const [stats, setStats] = useState<MerchantStats | null>(null);
  const [draft, setDraft] = useState<{ firstName: string; lastName: string; phone: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");

  function edit() {
    if (!profile) return;
    animateLayout(motion);
    setPanel(null);
    setUpdated(false);
    setErrors({});
    setSaveError("");
    setDraft({
      firstName: profile.firstName ?? "",
      lastName: profile.lastName ?? "",
      phone: profile.phone ?? "",
    });
  }

  function change(field: "firstName" | "lastName" | "phone", value: string) {
    setDraft(current => current && { ...current, [field]: value });
    setErrors(current => ({ ...current, [field]: "" }));
    setSaveError("");
  }

  async function save() {
    if (!draft || saving) return;
    const firstName = draft.firstName.trim();
    const lastName = draft.lastName.trim();
    const phone = draft.phone.trim();
    const invalid: Record<string, string> = {};
    if (!firstName) invalid.firstName = "Enter your first name.";
    if (!/^[+0-9][0-9 ()-]{6,14}$/.test(phone)) invalid.phone = "Enter a valid phone number.";
    setErrors(invalid);
    setSaveError("");
    if (Object.keys(invalid).length) return;

    setSaving(true);
    try {
      await updateProfile({ firstName, lastName, phone });
      animateLayout(motion);
      setDraft(null);
      setUpdated(true);
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors.length) {
        const fields = error.fieldErrors.filter(({ field }) => field && ["firstName", "lastName", "phone"].includes(field));
        setErrors(Object.fromEntries(fields.map(({ field, message }) => [field, message])));
        if (!fields.length) setSaveError(error.message);
      } else {
        setSaveError(error instanceof ApiError ? error.message : "Couldn’t save your profile. Try again.");
      }
    } finally {
      setSaving(false);
    }
  }


  useFocusEffect(
    useCallback(() => {
      if (!isMerchant) return;
      OrderApi.merchantStats(30)
        .then(setStats)
        .catch(() => setStats(null));
    }, [isMerchant])
  );

  function toggle(next: "about" | "shop" | "logout" | "delete") {
    if (saving || loggingOut || deleting) return;
    animateLayout(motion);
    setDeleteError("");
    setPanel(current => current === next ? null : next);
  }

  const shareUrl = process.env.EXPO_PUBLIC_SHARE_URL?.trim();
  const shareMessage = [
      "StockUp helps you find what’s in stock at shops nearby and reserve it for pickup.",
      shareUrl && /^https?:\/\//i.test(shareUrl) ? shareUrl : undefined,
  ].filter(Boolean).join("\n");

  async function shareApp() {
    try {
      if (Platform.OS === "web") {
        if (typeof navigator.share === "function") {
          await navigator.share({ title: "StockUp", text: shareMessage });
        } else if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareMessage);
          toast("StockUp invitation copied.", "positive");
        } else {
          setShowShareText(true);
        }
      } else {
        await Share.share({ title: "StockUp", message: shareMessage });
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      if (Platform.OS === "web") setShowShareText(true);
      else toast("Couldn’t open sharing. Try again.", "urgent");
    }
  }

  async function logOut() {
    setLoggingOut(true);
    try {
      await signOut();
    } catch {
      toast("Couldn’t log out. Try again.", "urgent");
      setLoggingOut(false);
    }
  }

  async function removeAccount() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteProfile();
      toast("Your profile was deleted.", "positive");
    } catch (error) {
      setDeleteError(error instanceof ApiError ? error.fieldErrors[0]?.message ?? error.message : "Couldn’t delete your profile. Try again.");
    } finally {
      setDeleting(false);
    }
  }

  const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") || "Your profile";
  const initials = [profile?.firstName?.[0], profile?.lastName?.[0]].filter(Boolean).join("") || email?.[0] || "?";

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={[contentWidth.column, styles.content, { paddingTop: insets.top + spacing.md }]}>
        <View style={styles.pageHeader}>
          <Text accessibilityRole="header" weight="bold" style={styles.pageTitle}>My account</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Pickup area" onPress={openArea} style={styles.location}>
            <CustomerIcon name="pin" />
          </Pressable>
        </View>

        <View style={styles.identity}>
          <View style={styles.identityRow}>
            <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text weight="bold" style={styles.initials}>{initials.toUpperCase()}</Text>
            </View>
            <View style={styles.identityCopy}>
              <Text variant="h2" weight="bold" style={styles.name}>{name}</Text>
              <Text variant="bodySm" color={color.neutral.inkFaint}>{profile?.role === "MERCHANT" ? "Shopkeeper account" : "Shopper account"}</Text>
            </View>
          </View>
          <View style={styles.identityFooter}>
            {email && <Text variant="bodySm" color={color.neutral.inkFaint} selectable>{email}</Text>}
            <Text variant="bodySm" weight="semibold">{profile?.phone ?? "Add a phone number"}</Text>
          </View>
        </View>

        {updated && <FadeIn><View style={styles.updated}><CustomerIcon name="check" />
          <Text variant="bodySm" accessibilityLiveRegion="polite" color={color.brand[600]}>Profile updated</Text>
        </View></FadeIn>}
        <View style={styles.section}>
          <Text accessibilityRole="header" variant="caption" color={color.neutral.inkMuted}>Account</Text>
          <MenuRow label="Edit profile" icon="Edit" onPress={draft ? () => setDraft(null) : edit} expanded={!!draft} disabled={saving || !profile} />
          {draft && (
            <View style={styles.detail}>
              <TextField label="First name" accessibilityLabel="First name" autoCapitalize="words"
                autoComplete="given-name" maxLength={100} value={draft.firstName}
                onChangeText={value => change("firstName", value)} error={errors.firstName} editable={!saving} />
              <TextField label="Last name (optional)" accessibilityLabel="Last name (optional)" autoCapitalize="words"
                autoComplete="family-name" maxLength={100} value={draft.lastName}
                onChangeText={value => change("lastName", value)} error={errors.lastName} editable={!saving} />
              <TextField label="Phone number" accessibilityLabel="Phone number" keyboardType="phone-pad"
                autoComplete="tel" maxLength={15} value={draft.phone}
                onChangeText={value => change("phone", value)} error={errors.phone} editable={!saving} />
              {!!saveError && <Text accessibilityRole="alert" color={color.status.urgent.strong}>{saveError}</Text>}
              <Button label="Save changes" onPress={save} loading={saving} />
              <Button label="Cancel" variant="ghost" onPress={() => setDraft(null)} disabled={saving} />
            </View>
          )}
          {isMerchant && store && merchantProfile && <>
            <MenuRow label="Your shop" icon="Shop" onPress={() => toggle("shop")} expanded={panel === "shop"} />
            {panel === "shop" && (
              <View style={styles.detail}>
                <Text variant="h3">{store.name}</Text>
                <Text variant="bodySm" color={color.neutral.inkMuted}>
                  {[store.addressLine1, store.city, store.state, store.postalCode].filter(Boolean).join(", ")}
                </Text>
                <View style={styles.scoreRow}>
                  <BharosaRing score={stats?.bharosaScore ?? merchantProfile.bharosaScore} />
                  <View style={styles.identityCopy}>
                    <Text variant="body" weight="bold">Bharosa Score</Text>
                    <Text variant="bodySm" color={color.neutral.inkMuted}>Based on request replies and pickup reliability.</Text>
                  </View>
                </View>
                {stats && <>
                  <Text variant="caption" color={color.neutral.inkMuted}>Last 30 days</Text>
                  <Info label="Orders completed" value={String(stats.ordersCompleted)} />
                  <Info label="Average reply" value={replyTime(stats.averageResponseSeconds)} />
                  <Info label="Requests answered" value={percent(stats.answeredRate)} />
                  <Info label="Completion rate" value={percent(stats.completionRate)} />
                  <Info label="Cancellations" value={percent(stats.cancellationRate)} />
                  <Info label="Different shoppers" value={String(stats.distinctCustomers)} />
                </>}
              </View>
            )}
          </>}
        </View>

        <View style={styles.section}>
          <Text accessibilityRole="header" variant="caption" color={color.neutral.inkMuted}>StockUp</Text>
          <MenuRow label="About us" icon="About" onPress={() => toggle("about")} expanded={panel === "about"} />
          {panel === "about" && (
            <View style={styles.detail}>
              <Text variant="body" weight="bold">How StockUp works</Text>
              <Text variant="bodySm" color={color.neutral.inkMuted}>
                StockUp lets you ask neighbourhood shops what they have in stock before you make the trip.
                Compare their replies and reserve an offer for pickup.
              </Text>
            </View>
          )}
          <MenuRow label="Share the app" icon="Share" onPress={shareApp} />
          {showShareText && <Text selectable style={styles.detail} variant="bodySm" color={color.neutral.inkMuted}>{shareMessage}</Text>}
        </View>
        <View style={styles.section}>
          <MenuRow label="Log out" icon="Log out" onPress={() => toggle("logout")} disabled={saving || loggingOut || deleting} />
          <MenuRow label="Delete profile" icon="Delete" onPress={() => toggle("delete")}
            danger disabled={saving || loggingOut || deleting} />
        </View>
      </ScrollView>
      {panel === "logout" && <ShopperSheet title="Log out" onClose={() => { if (!loggingOut) setPanel(null); }}>
        <Text variant="bodySm">Log out of StockUp on this device?</Text>
        <Button label="Confirm log out" onPress={logOut} loading={loggingOut} />
        <Button label="Cancel" onPress={() => setPanel(null)} variant="secondary" disabled={loggingOut} />
      </ShopperSheet>}
      {panel === "delete" && <ShopperSheet title="Delete profile" onClose={() => { if (!deleting) setPanel(null); }}>
        <Text variant="bodySm">This permanently removes your profile and sign-in access. Past transaction records are retained.</Text>
        {isMerchant && <Text variant="bodySm">Your shop will stop receiving requests and disappear from nearby discovery.</Text>}
        {!!deleteError && <Text variant="bodySm" accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{deleteError}</Text>}
        <Button label="Permanently delete profile" variant="danger" loading={deleting} onPress={removeAccount} />
        <Button label="Keep my profile" variant="secondary" disabled={deleting} onPress={() => setPanel(null)} />
      </ShopperSheet>}
    </KeyboardAvoidingView>
  );
}

function MenuRow({ label, icon, onPress, expanded, danger, disabled }: {
  label: string;
  icon: string;
  onPress: () => void;
  expanded?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const tint = danger ? color.status.urgent.strong : color.brand[700];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded, disabled }}
      onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} disabled={disabled}
      style={({ pressed }) => [styles.menuRow, (pressed || focused) && styles.menuActive, disabled && styles.disabled]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <TabIcon route={icon} focused={false} color={tint} />
      </View>
      <Text weight="semibold" color={danger ? tint : color.neutral.ink} style={styles.menuLabel}>{label}</Text>
      <CustomerIcon name={expanded ? "down" : "arrow"} size={16} tint={tint} />
    </Pressable>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <View style={styles.infoRow}>
    <Text variant="bodySm" color={color.neutral.inkMuted} style={styles.menuLabel}>{label}</Text>
    <Text variant="bodySm" weight="semibold">{value}</Text>
  </View>;
}

function percent(value: number | null) {
  return value == null ? "—" : `${Math.round(value * 100)}%`;
}

function replyTime(seconds: number | null) {
  if (seconds == null) return "—";
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.xl },
  pageHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  pageTitle: { fontSize: 29, lineHeight: 36, letterSpacing: -0.7, flex: 1 },
  location: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center",
    backgroundColor: color.brand[100] },
  updated: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  identity: {
    backgroundColor: color.brand[100], borderRadius: radius.lg, borderWidth: 1, borderColor: color.neutral.border, padding: spacing.md, gap: spacing.md },
  identityRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  avatar: { width: 52, height: 52, alignItems: "center", justifyContent: "center", borderRadius: radius.pill,
    backgroundColor: frost.header, borderColor: color.brand[100], borderWidth: 1 },
  initials: { color: color.brand[700], fontSize: 19, lineHeight: 26, letterSpacing: -.25 },
  identityCopy: { flex: 1, minWidth: 0, gap: 3 },
  name: { fontFamily: font.body.bold, fontSize: 21, lineHeight: 28, letterSpacing: -.55 },
  identityFooter: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.sm,
    rowGap: spacing.xxs, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: color.neutral.border },
  section: { gap: 0 },
  menuRow: { flexDirection: "row", minHeight: 56, alignItems: "center", gap: spacing.sm, paddingHorizontal: 2,
    paddingVertical: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.border },
  menuActive: { backgroundColor: color.brand[50] },
  menuLabel: { flex: 1, minWidth: 0 },
  disabled: { opacity: .55 },
  detail: { paddingVertical: spacing.sm, gap: spacing.xs },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginVertical: spacing.xs },
  infoRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
});
