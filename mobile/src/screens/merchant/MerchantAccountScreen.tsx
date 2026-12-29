import { useRef, useState, type PropsWithChildren } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation, usePreventRemove, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { ApiError } from "../../api/client";
import { BrandLogo } from "../../components/BrandLogo";
import { Button } from "../../components/Button";
import { ContentSkeleton } from "../../components/ContentSkeleton";
import { CustomerIcon } from "../../components/CustomerUI";
import { ShopperSheet } from "../../components/DiscoveryFilters";
import { MerchantCardSkeleton } from "../../components/MerchantFeedCards";
import { MerchantRow, MerchantSurface } from "../../components/MerchantSurface";
import { FadeIn, PressableScale } from "../../components/Motion";
import { PinMap } from "../../components/PinMap";
import { TabIcon } from "../../components/TabIcon";
import { Text } from "../../components/Text";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { confirmationFeedback } from "../../lib/interactionFeedback";
import { useAuth } from "../../state/AuthContext";
import { contentWidth } from "../../theme/layoutStyles";
import { color, radius, spacing } from "../../theme/tokens";

type Section = "shop" | "address" | "profile" | "privacy" | "help" | "about";
const titles: Record<Section, string> = {
  shop: "Shop details", address: "Shop address", profile: "Edit profile",
  privacy: "Privacy and security", help: "Help and support", about: "About StockUp",
};
const noop = () => {};

export function MerchantAccountScreen() {
  const nav = useNavigation<any>();
  const { store, profile, signOut } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const toast = useToast();
  const open = (section: Section) => nav.navigate("MerchantAccountDetail", { section });
  async function logout() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try { await signOut(); }
    catch {
      toast("Couldn’t log out. Try again.", "urgent");
      locked.current = false;
      setBusy(false);
    }
  }
  return <MerchantSurface title="My shop" subtitle="Manage your shop and account">
    <ScrollView contentContainerStyle={[contentWidth.column, styles.content]}>
      {store && profile ? <PressableScale onPress={() => open("shop")} accessibilityLabel={`${store.name}, shop details`}
        scaleTo={0.98} style={styles.identity}>
        <View style={styles.avatar}><TabIcon route="Shops" focused={false} color={color.neutral.ink} /></View>
        <View style={styles.copy}>
          <Text variant="h3" weight="bold">{store.name}</Text>
          <Text variant="bodySm">{[profile.firstName, profile.lastName].filter(Boolean).join(" ")}</Text>
          <Text variant="caption" color={color.neutral.inkMuted}>Shopkeeper account</Text>
          <Text variant="bodySm" color={color.neutral.inkMuted}>{profile.email}</Text>
          {!!profile.phone && <Text variant="bodySm" color={color.neutral.inkMuted}>{profile.phone}</Text>}
        </View>
        <CustomerIcon name="arrow" size={16} />
      </PressableScale> : <MerchantCardSkeleton label="Loading shop profile" lines={4} />}
      <SettingsGroup title="Shop management">
        <MerchantRow label={titles.shop} icon="Shops" onPress={() => open("shop")} />
        <MerchantRow label={titles.address} icon="Shop" onPress={() => open("address")} />
      </SettingsGroup>
      <SettingsGroup title="Account and preferences">
        <MerchantRow label={titles.profile} icon="Edit" onPress={() => open("profile")} />
        <MerchantRow label={titles.privacy} icon="You" onPress={() => open("privacy")} />
      </SettingsGroup>
      <SettingsGroup title="Support and information">
        <MerchantRow label={titles.help} icon="About" onPress={() => open("help")} />
        <MerchantRow label={titles.about} icon="About" onPress={() => open("about")} />
      </SettingsGroup>
      <MerchantRow label="Log out" icon="Log out" danger onPress={() => setConfirm(true)} />
    </ScrollView>
    {confirm && <ShopperSheet closeIcon title="Log out of StockUp?" onClose={() => { if (!locked.current) setConfirm(false); }}>
      <Text variant="bodySm">You can sign in again using your registered account.</Text>
      <Button label="Log out" variant="danger" onPress={logout} loading={busy} />
      <Button label="Cancel" variant="secondary" onPress={() => setConfirm(false)} disabled={busy} />
    </ShopperSheet>}
  </MerchantSurface>;
}

function SettingsGroup({ title, children }: PropsWithChildren<{ title: string }>) {
  return <View><Text variant="h3" accessibilityRole="header" weight="bold">{title}</Text>{children}</View>;
}

export function MerchantAccountDetailScreen() {
  const nav = useNavigation<any>();
  const { section } = useRoute<any>().params as { section: Section };
  const { store, profile } = useAuth();
  const location = store?.latitude != null && store.longitude != null
    ? { latitude: store.latitude, longitude: store.longitude } : null;
  if (section === "profile" && profile) return <MerchantProfileEditor
    initial={{ firstName: profile.firstName ?? "", lastName: profile.lastName ?? "", phone: profile.phone ?? "" }} email={profile.email} />;
  return <MerchantSurface title={titles[section]} onBack={() => nav.goBack()}>
    <ScrollView contentContainerStyle={[contentWidth.column, styles.content]}>
      {section === "shop" && (store ? <View style={styles.panel}>
        <Text variant="h2" weight="bold">{store.name}</Text>
        <Text variant="bodySm">{store.businessType.replaceAll("_", " ").toLowerCase().replace(/^./, first => first.toUpperCase())}</Text>
        {!!profile?.email && <Text variant="bodySm" selectable>{profile.email}</Text>}
        {!!profile?.phone && <Text variant="bodySm" selectable>{profile.phone}</Text>}
        <MerchantRow label="Shop address" icon="Shop" onPress={() => nav.push("MerchantAccountDetail", { section: "address" })} />
      </View> : <ContentSkeleton label="Loading shop details" height={140} />)}
      {section === "address" && (store ? <>
        <View style={styles.panel}>
          <Text accessibilityRole="header" variant="h3">Registered address</Text>
          <Text selectable>{[store.addressLine1, store.addressLine2, store.city, store.state, store.postalCode, store.country].filter(Boolean).join(", ")}</Text>
        </View>
        {location && <View style={styles.map}><PinMap target={location} preview moving={false} onMove={noop} onSettled={noop} onReady={noop} /></View>}
      </> : <ContentSkeleton label="Loading shop address" height={160} />)}
      {section === "privacy" && <MerchantPrivacy />}
      {section === "help" && <View style={styles.panel}>
        <HelpItem title="Reply to a basket request">Open Requests and mark each item Available, Partial, or Not available. For a partial item, enter the quantity you can supply.</HelpItem>
        <HelpItem title="Verify a pickup">Open the reservation in Pickups and enter the six-digit code shown by the customer before handing over the items.</HelpItem>
        <HelpItem title="Pause incoming requests">Use the availability control on Shop to pause new requests. Existing pickups are still managed in Pickups.</HelpItem>
        <HelpItem title="When a pickup expires">An expired pickup can no longer be collected using its original code. Review its status under All in Pickups.</HelpItem>
      </View>}
      {section === "about" && <View style={styles.panel}>
        <BrandLogo size={64} /><Text variant="h2" weight="bold">StockUp</Text>
        {Constants.expoConfig?.version && <Text variant="bodySm">Version {Constants.expoConfig.version}</Text>}
        <Text variant="bodySm">StockUp helps shoppers check availability, reserve items, and collect from nearby shops.</Text>
      </View>}
      {section === "profile" && <ContentSkeleton label="Loading your profile" height={180} />}
    </ScrollView>
  </MerchantSurface>;
}

function HelpItem({ title, children }: PropsWithChildren<{ title: string }>) {
  return <View style={styles.help}><Text variant="h3" weight="bold">{title}</Text><Text variant="bodySm">{children}</Text></View>;
}

type ProfileFields = { firstName: string; lastName: string; phone: string };
function MerchantProfileEditor({ initial, email }: { initial: ProfileFields; email: string }) {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { updateProfile } = useAuth();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const locked = useRef(false);
  const dirty = Object.keys(draft).some(key => draft[key as keyof ProfileFields] !== saved[key as keyof ProfileFields]);
  usePreventRemove(dirty || busy, ({ data }) => {
    if (!locked.current) setDiscard(() => () => nav.dispatch(data.action));
  });
  async function save() {
    if (locked.current) return;
    const next = { firstName: draft.firstName.trim(), lastName: draft.lastName.trim(), phone: draft.phone.trim() };
    if (!next.firstName) { setError("Enter your first name."); return; }
    if (!/^[+0-9][0-9 ()-]{6,19}$/.test(next.phone)) { setError("Enter a valid phone number."); return; }
    locked.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setError("");
    try {
      await updateProfile(next);
      setDraft(next);
      setSaved(next);
      setUpdated(true);
      confirmationFeedback();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.fieldErrors[0]?.message ?? failure.message : "Couldn’t save your profile. Try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  function change(field: keyof ProfileFields, value: string) {
    setError("");
    setUpdated(false);
    setDraft(previous => ({ ...previous, [field]: value }));
  }
  return <MerchantSurface title="Edit profile" onBack={() => nav.goBack()}>
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[contentWidth.column, styles.content]}>
        <View style={styles.avatar}><Text weight="bold">{(draft.firstName[0] ?? email[0])?.toUpperCase()}</Text></View>
        <TextField label="First name" value={draft.firstName} editable={!busy} maxLength={100} autoCapitalize="words" onChangeText={value => change("firstName", value)} />
        <TextField label="Last name (optional)" value={draft.lastName} editable={!busy} maxLength={100} autoCapitalize="words" onChangeText={value => change("lastName", value)} />
        <TextField label="Registered email" value={email} editable={false} />
        <TextField label="Phone number" value={draft.phone} editable={!busy} keyboardType="phone-pad" maxLength={20} onChangeText={value => change("phone", value)} />
        {!!error && <Text accessibilityRole="alert" color={color.status.urgent.strong}>{error}</Text>}
        {updated && <FadeIn fromScale={0.95} style={styles.success}><CustomerIcon name="check" tint={color.status.positive.strong} />
          <Text accessibilityLiveRegion="polite" color={color.status.positive.strong}>Profile updated</Text></FadeIn>}
      </ScrollView>
      <View style={[styles.footer, contentWidth.column, { paddingBottom: Math.max(spacing.sm, insets.bottom) }]}>
        <Button label="Save changes" onPress={save} loading={busy} disabled={!dirty} />
      </View>
    </KeyboardAvoidingView>
    {discard && <ShopperSheet closeIcon title="Discard changes?" onClose={() => setDiscard(null)}>
      <Text variant="bodySm">Your profile changes haven’t been saved.</Text>
      <Button label="Keep editing" variant="secondary" onPress={() => setDiscard(null)} />
      <Button label="Discard changes" variant="danger" onPress={() => { setDiscard(null); discard(); }} />
    </ShopperSheet>}
  </MerchantSurface>;
}

function MerchantPrivacy() {
  const { profile, deleteProfile } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  async function remove() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try { await deleteProfile(); }
    catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Couldn’t delete your profile. Try again.");
    } finally { locked.current = false; setBusy(false); }
  }
  return <>
    <View style={styles.panel}>
      <Text variant="h3">Registered account</Text>
      <Text selectable>{profile?.email}</Text>
      {!!profile?.phone && <Text selectable>{profile.phone}</Text>}
    </View>
    <MerchantRow label="Delete profile" icon="Delete" danger onPress={() => { setError(""); setConfirm(true); }} />
    {confirm && <ShopperSheet closeIcon title="Delete profile?" onClose={() => { if (!locked.current) setConfirm(false); }}>
      <Text variant="bodySm">This permanently removes sign-in access and hides your shop from discovery. Past transaction records are retained.</Text>
      {!!error && <Text accessibilityRole="alert" color={color.status.urgent.strong}>{error}</Text>}
      <Button label="Keep my profile" variant="secondary" onPress={() => setConfirm(false)} disabled={busy} />
      <Button label="Permanently delete profile" variant="danger" onPress={remove} loading={busy} />
    </ShopperSheet>}
  </>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  identity: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md,
    backgroundColor: color.neutral.surface, borderWidth: 1, borderColor: color.neutral.border, borderRadius: radius.lg },
  avatar: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: color.brand[100], alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, minWidth: 0, gap: spacing.xxs },
  panel: { padding: spacing.md, gap: spacing.sm, backgroundColor: color.neutral.surface,
    borderWidth: 1, borderColor: color.neutral.border, borderRadius: radius.lg },
  map: { height: 252, borderRadius: radius.lg, overflow: "hidden" },
  help: { paddingVertical: spacing.xs, gap: spacing.xxs },
  footer: { backgroundColor: color.neutral.background, padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.border },
  success: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
});
