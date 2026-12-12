import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { AppBar } from "../../components/AppBar";
import { Button } from "../../components/Button";
import { Text } from "../../components/Text";
import { useAuth } from "../../state/AuthContext";
import { ApiError } from "../../api/client";
import { color, spacing } from "../../theme/tokens";
import { contentWidth } from "../../theme/layoutStyles";

type Side = "customer" | "merchant";

const roles = [
  { side: "customer", title: "I’m shopping", description: "Ask nearby grocery shops what they have and reserve a pickup." },
  { side: "merchant", title: "I run a shop", description: "Reply to grocery requests and manage pickups at your shop." },
] as const;

export function ChooseRoleScreen() {
  const { chooseRole } = useAuth();
  const [selected, setSelected] = useState<Side | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    try {
      await chooseRole(selected);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn’t save your account type. Try again.");
      setBusy(false);
    }
  }

  return <View style={styles.screen}>
    <AppBar title="Choose your account type" />
    <ScrollView contentContainerStyle={[contentWidth.column, styles.content]}>
      <Text color={color.neutral.inkMuted}>Choose how you’ll use this account. The account type stays with this sign-in.</Text>
      {roles.map(role => (
        <View key={role.side} style={styles.option}>
          <Text variant="bodySm" color={color.neutral.inkMuted}>{role.description}</Text>
          <Button label={selected === role.side ? `${role.title} · Selected` : role.title}
            variant={selected === role.side ? "primary" : "secondary"} disabled={busy}
            onPress={() => { setSelected(role.side); setError(""); }} />
        </View>
      ))}
      {error && <Text color={color.status.urgent.strong} accessibilityLiveRegion="polite">{error}</Text>}
      <Button label="Continue" variant="basket" onPress={confirm} loading={busy} disabled={!selected} />
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.neutral.background },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  option: { gap: spacing.xs },
});
