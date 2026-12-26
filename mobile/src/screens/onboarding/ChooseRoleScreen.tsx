import { selectionFeedback } from "../../lib/interactionFeedback";
import React, { useRef, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { CustomerIcon } from "../../components/CustomerUI";
import { FadeIn } from "../../components/Motion";
import { Pressable, StyleSheet, View } from "react-native";
import { Button } from "../../components/Button";
import { Text } from "../../components/Text";
import { TabIcon } from "../../components/TabIcon";
import { useAuth } from "../../state/AuthContext";
import { ApiError } from "../../api/client";
import { color, frost, radius, spacing } from "../../theme/tokens";
import { SetupScreen } from "./SetupScreen";

type Side = "customer" | "merchant";

const roles = [
  { side: "customer", title: "Shop nearby", icon: "Lists", description: "Ask nearby shops what’s in stock and reserve items for pickup." },
  { side: "merchant", title: "Run a shop", icon: "Shop", description: "Reply to shopping requests and organise customer pickups." },
] as const;

export function WelcomeRoleScreen() {
  return <ChooseRoleScreen preview />;
}

export function ChooseRoleScreen({ preview = false }: { preview?: boolean } = {}) {
  const nav = useNavigation<any>();
  const { chooseRole } = useAuth();
  const [selected, setSelected] = useState<Side | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);

  async function confirm() {
    if (!selected || saving.current) return;
    if (preview) {
      nav.navigate("SignIn", { preferredRole: selected });
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await chooseRole(selected);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn’t save your account type. Try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <SetupScreen title="How will you use StockUp?"
      description={preview ? "Choose how you’d like to get started." : "Your choice is saved to your account."}
      onBack={preview ? () => nav.goBack() : undefined}
      steps={["Account", "Profile"]} current={0}>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {roles.map((role) => {
          const checked = selected === role.side;
          return (
            <Pressable key={role.side} accessibilityRole="radio" accessibilityState={{ checked, disabled: busy }}
              accessibilityLabel={`${role.title}. ${role.description}`} disabled={busy}
              style={({ pressed }) => [styles.option, checked && styles.checked, pressed && styles.pressed]}
              onPress={() => { if (!checked) selectionFeedback(); setSelected(role.side); setError(""); }}>
              <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.icon}>
                <TabIcon route={role.icon} focused={checked} color={color.brand[700]} />
              </View>
              <View style={styles.optionCopy}>
                <Text variant="h3">{role.title}</Text>
                <Text variant="bodySm" color={color.neutral.inkMuted}>{role.description}</Text>
              </View>
              <View style={[styles.radio, checked && styles.radioChecked]}>{checked && <FadeIn from={0} fromScale={0.85} duration={220}><CustomerIcon name="check" size={18} /></FadeIn>}</View>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text variant="bodySm" accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text> : null}
      <FadeIn key={selected ?? "none"} from={0} duration={220}>
        <Button label={selected === "merchant" ? "Continue as merchant" : selected === "customer" ? "Continue as shopper" : "Continue"}
          variant="basket" onPress={confirm} loading={busy} disabled={!selected} />
      </FadeIn>
    </SetupScreen>
  );
}

const styles = StyleSheet.create({
  options: { gap: spacing.sm },
  option: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm,
    backgroundColor: frost.header, borderWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.border,
    borderRadius: radius.lg,
  },
  checked: { backgroundColor: color.brand[300], borderColor: color.brand[700] },
  pressed: { opacity: 0.8 },
  icon: {
    width: 38, height: 38, borderRadius: radius.sm, backgroundColor: color.neutral.background,
    alignItems: "center", justifyContent: "center",
  },
  optionCopy: { flex: 1, minWidth: 0, gap: spacing.xxs },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5,
    borderColor: color.neutral.inkMuted, alignItems: "center", justifyContent: "center" },
  radioChecked: { borderColor: color.brand[700] },
});
