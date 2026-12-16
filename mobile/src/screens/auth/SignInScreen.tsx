import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo, Animated, Easing, Image, Keyboard, KeyboardAvoidingView,
  Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View,
} from "react-native";
import { Screen } from "../../components/Screen";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { OtpInput } from "../../components/OtpInput";
import { Logo } from "../../components/Logo";
import { AuthApi } from "../../api/endpoints";
import { useAuth } from "../../state/AuthContext";
import { color, radius, spacing } from "../../theme/tokens";
import { ApiError } from "../../api/client";

const RESEND_DELAY_MS = 60_000;
const groceries = require("../../../assets/customer-home/groceries.jpg");

export function SignInScreen() {
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const cooldowns = useRef(new Map<string, { until: number; sent: boolean }>());
  const busy = useRef(false);
  const motionAllowed = useRef(false);
  const entrance = useRef(new Animated.Value(1)).current;
  const { width, height, fontScale } = useWindowDimensions();
  const { signIn } = useAuth();

  const address = email.trim();
  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address);
  const compact = width < 360 || height < 680 || fontScale > 1.2;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (mounted) motionAllowed.current = !reduced;
    }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduced) => {
      motionAllowed.current = !reduced;
      if (reduced) entrance.setValue(1);
    });
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      mounted = false;
      entrance.stopAnimation();
      motion.remove();
      show.remove();
      hide.remove();
    };
  }, [entrance]);

  useEffect(() => {
    if (step !== "otp") return;
    const updateCountdown = () => {
      const until = cooldowns.current.get(address.toLowerCase())?.until ?? 0;
      setSecondsLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [address, step]);

  function openCodeStep() {
    setOtp("");
    setStep("otp");
    if (motionAllowed.current) {
      entrance.setValue(0);
      Animated.timing(entrance, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== "web",
      }).start();
    }
  }

  async function sendOtp() {
    if (!emailValid || busy.current) return;
    const key = address.toLowerCase();
    const cooldown = cooldowns.current.get(key);
    if (cooldown && cooldown.until > Date.now()) {
      if (step === "email" && cooldown.sent) {
        setError(null);
        openCodeStep();
      }
      return;
    }

    busy.current = true;
    setPending("send");
    setError(null);
    setNotice(null);
    try {
      await AuthApi.requestOtp(address);
      cooldowns.current.set(key, { until: Date.now() + RESEND_DELAY_MS, sent: true });
      setSecondsLeft(RESEND_DELAY_MS / 1000);
      if (step === "email") openCodeStep();
      else {
        setOtp("");
        setNotice("New code requested. Use the latest email.");
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        cooldowns.current.set(key, { until: Date.now() + RESEND_DELAY_MS, sent: cooldown?.sent ?? false });
        setSecondsLeft(RESEND_DELAY_MS / 1000);
        if (step === "email") openCodeStep();
        setError("Too many requests. Use the last code you received or wait to resend.");
      } else {
        setError("Couldn’t send a code. Check your connection and try again.");
      }
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function verify() {
    if (otp.length !== 6 || busy.current) return;
    busy.current = true;
    setPending("verify");
    setError(null);
    setNotice(null);
    try {
      await signIn(address, otp);
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        setError("Too many attempts. Wait a moment before trying again.");
      } else if (e instanceof ApiError && [400, 401].includes(e.status)) {
        setError("That code is invalid or expired. Check the latest email or request a new code.");
      } else {
        setError("Couldn’t verify the code. Check your connection and try again.");
      }
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  function changeEmail() {
    if (busy.current) return;
    Keyboard.dismiss();
    entrance.setValue(1);
    setError(null);
    setNotice(null);
    setOtp("");
    setStep("email");
  }

  return (
    <Screen scroll={false} padded={false}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.fill}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, compact && styles.compact, keyboardOpen && styles.keyboard]}
        >
          <View style={styles.wordmark}>
            <Logo size={34} />
            <Text variant="h3" color={color.brand[700]}>StockUp</Text>
          </View>

          {step === "email" ? (
            <View style={styles.form}>
              {!keyboardOpen && <Image source={groceries} resizeMode="cover" accessible={false}
                style={[styles.photo, compact && styles.photoCompact]} />}
              <View style={styles.heading}>
                <Text variant="hero" accessibilityRole="header">Sign in to StockUp</Text>
                <Text color={color.neutral.inkMuted}>Ask nearby shops what’s available for pickup.</Text>
              </View>
              <TextField
                label="Email address"
                placeholder="you@example.com"
                value={email}
                onChangeText={(value) => { setEmail(value); setError(null); }}
                editable={!pending}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="email"
                returnKeyType="go"
                error={error ?? undefined}
                onSubmitEditing={sendOtp}
              />
              <Button label="Send code" variant="basket" onPress={sendOtp} loading={pending === "send"} disabled={!emailValid} />
            </View>
          ) : (
            <Animated.View style={[styles.form, {
              opacity: entrance,
              transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
            }]}>
              <View style={styles.heading}>
                <Text variant="hero" accessibilityRole="header">Check your email</Text>
                <Text color={color.neutral.inkMuted}>Enter the 6-digit code for</Text>
                <Text weight="bold" style={styles.address}>{address}</Text>
                <Pressable accessibilityRole="button" onPress={changeEmail} disabled={!!pending} style={styles.changeEmail}>
                  <Text variant="bodySm" weight="bold" color={color.brand[700]}>Change email</Text>
                </Pressable>
              </View>
              <View style={styles.slip}>
                <Text variant="bodySm" weight="bold" color={color.brand[700]}>Sign-in code</Text>
                <OtpInput autoFocus value={otp} onChange={(value) => {
                  setOtp(value);
                  if (value) setError(null);
                }} editable={!pending} onSubmit={verify} />
              </View>
              {error || notice ? (
                <Text variant="bodySm" accessibilityLiveRegion="polite"
                  color={error ? color.status.urgent.strong : color.brand[700]}>{error ?? notice}</Text>
              ) : null}
              <Button label="Verify & continue" variant="basket" onPress={verify}
                loading={pending === "verify"} disabled={otp.length !== 6 || pending === "send"} />
              <View style={styles.help}>
                <Text variant="bodySm" color={color.neutral.inkMuted}>It can take a few minutes. Check spam too.</Text>
                <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!pending || secondsLeft > 0 }}
                  disabled={!!pending || secondsLeft > 0} onPress={sendOtp} style={styles.resend}>
                  <Text variant="bodySm" weight="bold" color={secondsLeft > 0 ? color.neutral.inkMuted : color.brand[700]}>
                    {pending === "send" ? "Requesting code…" : secondsLeft > 0 ? `Resend in ${secondsLeft}s` : "Resend code"}
                  </Text>
                </Pressable>
              </View>
            </Animated.View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    flexGrow: 1, width: "100%", maxWidth: 450, alignSelf: "center",
    justifyContent: "center", padding: spacing.xl, gap: spacing.lg,
  },
  compact: { padding: spacing.md, gap: spacing.md },
  keyboard: { justifyContent: "flex-start", paddingTop: spacing.sm, gap: spacing.sm },
  wordmark: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  photo: { width: "100%", height: 176, backgroundColor: color.brand[100], borderRadius: radius.md },
  photoCompact: { height: 116 },
  form: { gap: spacing.md },
  heading: { gap: spacing.xxs },
  address: { alignSelf: "stretch" },
  changeEmail: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center" },
  slip: {
    padding: spacing.sm, gap: spacing.xs, backgroundColor: color.brand[100],
    borderRadius: radius.md, borderTopWidth: 1, borderBottomWidth: 1,
    borderColor: color.neutral.borderStrong, borderStyle: "dashed",
  },
  help: { gap: spacing.xxs },
  resend: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
});
