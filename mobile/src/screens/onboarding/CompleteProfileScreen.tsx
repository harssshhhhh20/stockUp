import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { ApiError } from "../../api/client";
import { useAuth } from "../../state/AuthContext";
import { useShoppingArea } from "../../state/ShoppingArea";
import { animateLayout, useMotionEnabled } from "../../theme/motion";
import { color, spacing } from "../../theme/tokens";
import { SetupScreen } from "./SetupScreen";

const phonePattern = /^[+0-9][0-9 \-()]{6,19}$/;

export function CompleteProfileScreen() {
  const { profile, updateProfile, needsPickupSetup } = useAuth();
  const area = useShoppingArea();
  const motion = useMotionEnabled();
  const [firstName, setFirstName] = useState(profile?.firstName ?? "");
  const [lastName, setLastName] = useState(profile?.lastName ?? "");
  const [showLastName, setShowLastName] = useState(!!profile?.lastName);
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const isMerchant = profile?.role === "MERCHANT";
  const phoneValid = phonePattern.test(phone.trim()) && phone.replace(/\D/g, "").length >= 7;
  const valid = !!firstName.trim() && phoneValid;

  async function save() {
    if (!valid || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim() || null,
        phone: phone.trim(),
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.fieldErrors[0]?.message ?? e.message : "Couldn’t save your profile. Try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <SetupScreen title={isMerchant ? "Your shop contact" : "Your pickup contact"}
      description={isMerchant ? "Customers see your name when they reserve with your shop." : "Use a name and number the shop can reach for pickup."}
      steps={isMerchant ? ["Account", "Profile", "Shop"] : ["Account", "Profile"]} current={1}>
      <TextField label="First name" placeholder="Enter your first name" value={firstName} onChangeText={setFirstName}
        autoCapitalize="words" autoComplete="given-name" maxLength={100} editable={!busy} />
      {showLastName ? (
        <TextField label="Last name (optional)" value={lastName} onChangeText={setLastName} autoCapitalize="words"
          autoComplete="family-name" maxLength={100} editable={!busy} />
      ) : (
        <Pressable accessibilityRole="button" onPress={() => {
          animateLayout(motion);
          setShowLastName(true);
        }} style={styles.link}>
          <Text variant="bodySm" weight="bold" color={color.brand[700]}>Add last name</Text>
        </Pressable>
      )}
      <TextField label="Phone number" placeholder="+91 98765 43210" value={phone} onChangeText={setPhone}
        keyboardType="phone-pad" autoComplete="tel" editable={!busy} onBlur={() => setPhoneTouched(true)}
        error={phoneTouched && !!phone.trim() && !phoneValid ? "Enter a valid phone number, including the area code if needed." : undefined} />
      {!isMerchant && !needsPickupSetup && (
        <View style={styles.area}>
          <Text variant="h3">Pickup area</Text>
          <Text variant="bodySm" color={color.neutral.inkMuted}>
            {area.coords ? [area.coords.label, area.coords.address].filter(Boolean).join(" · ") || "Area selected"
              : "Choose an area now or set it when you browse nearby shops."}
          </Text>
          <Pressable accessibilityRole="button" style={styles.link} onPress={area.open}>
            <Text variant="bodySm" weight="bold" color={color.brand[700]}>{area.coords ? "Change area" : "Choose pickup area"}</Text>
          </Pressable>
        </View>
      )}
      {error ? <Text variant="bodySm" accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text> : null}
      <Button label={isMerchant ? "Continue to shop setup" : needsPickupSetup ? "Continue to pickup area" : "Start shopping"} variant="basket" onPress={save}
        loading={busy} disabled={!valid} />
    </SetupScreen>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center" },
  area: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.borderStrong,
    paddingTop: spacing.sm, gap: spacing.xxs },
});
