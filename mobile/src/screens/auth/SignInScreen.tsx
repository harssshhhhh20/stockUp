import { FadeIn } from "../../components/Motion";
import { BrandLogo } from "../../components/BrandLogo";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated, Keyboard, KeyboardAvoidingView,
  Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View,
} from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { CustomerIcon } from "../../components/CustomerUI";
import { Screen } from "../../components/Screen";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { OtpInput } from "../../components/OtpInput";
import { AuthApi } from "../../api/endpoints";
import { useAuth } from "../../state/AuthContext";
import { color, frost, font, spacing } from "../../theme/tokens";
import { motionTokens, useMotionEnabled } from "../../theme/motion";
import { ApiError } from "../../api/client";

const RESEND_DELAY_MS = 60_000;

export function SignInScreen() {
  const nav = useNavigation<any>();
  const { params } = useRoute();
  const { preferredRole } = (params ?? {}) as { preferredRole?: "customer" | "merchant" };
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState<"send" | "verify" | null>(null);
  const [verified, setVerified] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const cooldowns = useRef(new Map<string, number>());
  const busy = useRef(false);
  const motion = useMotionEnabled();
  const progress = useRef(new Animated.Value(0)).current;
  const { width, height, fontScale } = useWindowDimensions();
  const { signIn } = useAuth();

  const address = email.trim().toLowerCase();
  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address);
  const compact = width < 360 || height < 680 || fontScale > 1.2;
  const codeStep = step === "otp";

  useEffect(() => {
    if (!pending) {
      setSlowRequest(false);
      return;
    }
    const timer = setTimeout(() => setSlowRequest(true), 5000);
    return () => clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (step !== "otp") return;
    const updateCountdown = () => {
      const until = cooldowns.current.get(address.toLowerCase()) ?? 0;
      setSecondsLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [address, step]);

  useEffect(() => {
    const next = codeStep ? 1 : 0;
    if (!motion) {
      progress.setValue(next);
      return;
    }
    const transition = Animated.timing(progress, {
      toValue: next,
      duration: motionTokens.navigation,
      easing: motionTokens.ease,
      useNativeDriver: motionTokens.native,
      isInteraction: false,
    });
    transition.start();
    return () => transition.stop();
  }, [codeStep, motion, progress]);

  function openCodeStep() {
    setOtp("");
    setStep("otp");
  }

  async function sendOtp() {
    if (!emailValid || busy.current) return;
    const key = address.toLowerCase();
    const cooldown = cooldowns.current.get(key);
    if (cooldown && cooldown > Date.now()) {
      if (step === "email") {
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
      cooldowns.current.set(key, Date.now() + RESEND_DELAY_MS);
      setSecondsLeft(RESEND_DELAY_MS / 1000);
      if (step === "email") openCodeStep();
      else {
        setOtp("");
        setNotice("New code requested. Use the latest email.");
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        cooldowns.current.set(key, Date.now() + RESEND_DELAY_MS);
        setSecondsLeft(RESEND_DELAY_MS / 1000);
        if (step === "email") openCodeStep();
        setError(e.message || "Use the latest code you received or wait to resend.");
      } else if (e instanceof ApiError && e.status === 503) {
        setError("StockUp couldn’t send the email right now. Try again in a minute.");
      } else if (e instanceof ApiError && e.status === 0) {
        setError("StockUp took too long to respond. Check your inbox before requesting another code.");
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
      await signIn(address, otp, preferredRole, () => setVerified(true));
    } catch (e) {
      setVerified(false);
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
    setError(null);
    setNotice(null);
    setOtp("");
    setStep("email");
  }

  return (
    <Screen scroll={false} padded={false}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.fill}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
          <View style={[styles.column, styles.brandBar, compact && styles.narrowColumn]}>
            <BrandLogo launchTarget size={37} variant="lockup" />
            {(codeStep || nav.canGoBack()) && <Pressable accessibilityRole="button" accessibilityLabel="Go back" disabled={!!pending}
              onPress={() => codeStep ? changeEmail() : nav.goBack()} style={styles.back}>
              <CustomerIcon name="back" />
            </Pressable>}
          </View>

          <View style={styles.masthead}>
            <View style={[
              styles.column, styles.mastheadInner, compact && styles.narrowColumn,
              keyboardOpen && styles.mastheadKeyboard,
            ]}>
              <Text variant="hero" accessibilityRole="header" color={color.neutral.ink}
                style={[styles.title, (compact || keyboardOpen) && styles.titleCompact]}>
                {codeStep ? "Check your email" : "Sign in with email"}
              </Text>
              <Text color={color.neutral.ink}>
                {codeStep ? "Enter the 6-digit code from your email." : "Use your email to get a one-time sign-in code."}
              </Text>

              <View style={styles.steps} accessible accessibilityLabel={codeStep ? "Step 2 of 2, Code" : "Step 1 of 2, Email"}>
                <View style={styles.step}>
                  <View style={[styles.track, styles.filledTrack]} />
                  <Text variant="bodySm" weight="bold" color={color.neutral.ink}>1. Email</Text>
                </View>
                <View style={styles.step}>
                  <View style={styles.track}>
                    <Animated.View style={[styles.filledTrack, styles.trackFill, {
                      transform: [{ scaleX: progress }],
                    }]} />
                  </View>
                  <Text variant="bodySm" weight={codeStep ? "bold" : "medium"}
                    color={codeStep ? color.neutral.ink : color.neutral.inkMuted}>2. Code</Text>
                </View>
              </View>
            </View>
          </View>

          <FadeIn key={codeStep ? "code" : "email"} style={[styles.column, styles.form, compact && styles.narrowColumn]}>
            {!codeStep ? (
              <>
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
                <Button label="Send code" variant="basket" onPress={sendOtp}
                  compactLoading loading={pending === "send"} disabled={!emailValid} />
                {!preferredRole && <Button label="Create account" variant="ghost" disabled={!!pending} onPress={() => nav.navigate("WelcomeRole")} />}
              </>
            ) : (
              <>
                <View style={styles.destination}>
                  <View style={styles.address}>
                    <Text variant="bodySm" color={color.neutral.inkMuted}>Email address</Text>
                    <Text weight="bold" selectable>{address}</Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!pending }}
                    onPress={changeEmail} disabled={!!pending} style={styles.textAction}>
                    <Text variant="bodySm" weight="bold" color={color.brand[700]} style={styles.underlined}>Change email</Text>
                  </Pressable>
                </View>
                <View style={styles.codeField}>
                  <Text variant="bodySm" weight="semibold" color={color.neutral.inkMuted}>Sign-in code</Text>
                  <OtpInput autoFocus value={otp} onChange={(value) => {
                    setOtp(value);
                    if (value) setError(null);
                  }} editable={!pending} onSubmit={verify} invalid={!!error} />
                </View>
                {error || notice ? (
                  <Text variant="bodySm" accessibilityLiveRegion="polite"
                    color={error ? color.status.urgent.strong : color.brand[700]}>{error ?? notice}</Text>
                ) : null}
                {verified ? <FadeIn from={0} fromScale={0.92} duration={350}>
                  <View style={styles.verified} accessibilityLiveRegion="polite">
                    <CustomerIcon name="check" tint={color.status.positive.strong} />
                    <Text color={color.status.positive.strong} weight="semibold">Email verified</Text>
                  </View>
                </FadeIn> : <Button label="Verify & continue" variant="basket" onPress={verify}
                  compactLoading loading={pending === "verify"} disabled={otp.length !== 6 || pending === "send"} />}
                <View style={styles.recovery}>
                  <Text weight="bold">Didn’t get the code?</Text>
                  <Text variant="bodySm" color={color.neutral.inkMuted}>It can take a few minutes. Check your spam folder too.</Text>
                  <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!pending || secondsLeft > 0 }}
                    disabled={!!pending || secondsLeft > 0} onPress={sendOtp} style={styles.textAction}>
                    <Text variant="bodySm" weight="bold"
                      color={secondsLeft > 0 ? color.neutral.inkMuted : color.brand[700]}
                      style={secondsLeft === 0 && !pending && styles.underlined}>
                      {pending === "send" ? "Requesting code…" : secondsLeft > 0 ? `Resend in ${secondsLeft}s` : "Resend code"}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
            {pending && (
              <Text variant="bodySm" color={color.neutral.inkMuted} accessibilityLiveRegion="polite">
                {slowRequest ? "StockUp is taking longer to respond. This can happen after a period of inactivity."
                  : pending === "send" ? "Requesting your code…" : "Checking your code…"}
              </Text>
            )}
          </FadeIn>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1 },
  column: { width: "100%", maxWidth: 460, alignSelf: "center", paddingHorizontal: spacing.xl },
  narrowColumn: { paddingHorizontal: spacing.md },
  back: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  verified: { minHeight: 50, flexDirection: "row", gap: spacing.xs, alignItems: "center",
    justifyContent: "center", backgroundColor: color.status.positive.soft, borderRadius: 16 },
  brandBar: { minHeight: 66, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xs },
  masthead: { backgroundColor: color.brand[100], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: frost.edge },
  mastheadInner: { paddingTop: spacing.xxl, paddingBottom: spacing.lg, gap: spacing.xs },
  mastheadKeyboard: { paddingTop: spacing.md, paddingBottom: spacing.sm },
  title: { fontSize: 38, lineHeight: 44, letterSpacing: -1.2 },
  titleCompact: { fontSize: 30, lineHeight: 36, letterSpacing: -0.8 },
  steps: { flexDirection: "row", marginTop: spacing.md, gap: spacing.sm },
  step: { flex: 1, minWidth: 0, gap: spacing.xs },
  track: { height: 3, overflow: "hidden", backgroundColor: color.neutral.borderStrong },
  filledTrack: { backgroundColor: color.brand[500] },
  trackFill: { height: "100%", transformOrigin: "left center" },
  form: { paddingTop: spacing.xl, paddingBottom: spacing.xl, gap: spacing.md },
  destination: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs },
  address: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0, gap: spacing.xxs },
  textAction: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  underlined: { textDecorationLine: "underline" },
  codeField: { gap: 6 },
  recovery: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.neutral.borderStrong,
    paddingTop: spacing.md, gap: spacing.xxs },
});
