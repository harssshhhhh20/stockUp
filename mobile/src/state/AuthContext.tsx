import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useToast } from "../components/Toast";
import { AuthApi, StoreApi } from "../api/endpoints";
import {
  api,
  ApiError,
  clearTokens,
  getAccessToken,
  logout,
  setSessionExpiredHandler,
  setTokens,
} from "../api/client";
import { StoreResponse, UserProfile } from "../api/types";

type Mode = "customer" | "merchant";

/** Where onboarding should send someone, derived from one profile call. */
export type OnboardingStep =
  | "choose-role"
  | "complete-profile"
  | "setup-shop"
  | "done";


type AuthContextValue = {
  booting: boolean;
  startupFailed: boolean;
  retryStartup: () => Promise<void>;
  signedIn: boolean;
  profile: UserProfile | null;
  email: string | null;
  store: StoreResponse | null;
  /** Derived from the fork — which side of the app is on screen. */
  mode: Mode;

  /** What the app should show next. */
  onboardingStep: OnboardingStep;
  /** Answer the one-time fork. Permanent; the server rejects a second call. */
  chooseRole: (role: Mode) => Promise<void>;

  needsPickupSetup: boolean;
  finishPickupSetup: () => void;
  refresh: () => Promise<void>;
  updateProfile: (details: Parameters<typeof AuthApi.updateProfile>[0]) => Promise<void>;
  signIn: (email: string, otp: string, preferredRole?: Mode, onVerified?: () => void) => Promise<boolean>;
  signOut: () => Promise<void>;
  deleteProfile: () => Promise<void>;

  // Kept for screens that still read these.
  merchantProfile: { merchantId: string; bharosaScore: number } | null;
  refreshMerchantState: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [booting, setBooting] = useState(true);
  const [startupFailed, setStartupFailed] = useState(false);
  const restoring = React.useRef(false);
  const [needsPickupSetup, setNeedsPickupSetup] = useState(false);
  const finishPickupSetup = useCallback(() => setNeedsPickupSetup(false), []);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [store, setStore] = useState<StoreResponse | null>(null);

  const load = useCallback(async (preferredRole?: Mode) => {
    let me = await AuthApi.me();
    if (!me.role && preferredRole) {
      try {
        me = await AuthApi.chooseRole(preferredRole === "merchant" ? "MERCHANT" : "CUSTOMER");
      } catch {
        // The authorized role chooser can retry when the account still needs setup.
      }
    }

    // A merchant's store details are only needed once they have one.
    if (me.hasStore) {
      try {
        setStore(await StoreApi.me());
      } catch {
        setStore(null);
      }
    } else {
      setStore(null);
    }

    setProfile(me);
    return me;
  }, []);

  const retryStartup = useCallback(async () => {
    if (restoring.current) return;
    restoring.current = true;
    setBooting(true);
    try {
      if (await getAccessToken()) await load();
      setStartupFailed(false);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearTokens().catch(() => {});
        setProfile(null);
        setStartupFailed(false);
      } else {
        setStartupFailed(true);
      }
    } finally {
      restoring.current = false;
      setBooting(false);
    }
  }, [load]);

  useEffect(() => { void retryStartup(); }, [retryStartup]);

  const chooseRole = useCallback(async (role: Mode) => {
    const saved = await AuthApi.chooseRole(role === "merchant" ? "MERCHANT" : "CUSTOMER");
    setProfile(current => current?.id === saved.id ? saved : current);
  }, []);


  const signIn = useCallback(
    async (emailInput: string, otp: string, preferredRole?: Mode, onVerified?: () => void) => {
      const res = await AuthApi.verifyOtp(emailInput, otp);
      onVerified?.();
      await setTokens(res.accessToken, res.refreshToken);
      setNeedsPickupSetup(res.newUser);
      await load(res.newUser ? preferredRole : undefined);
      if (!res.newUser) toast("Welcome back to StockUp", "positive");
      return res.newUser;
    },
    [load, toast]
  );

  const signOut = useCallback(async () => {
    await logout();
    setProfile(null);
    setStore(null);
  }, []);

  const deleteProfile = useCallback(async () => {
    if (!profile) return;
    await AuthApi.deleteProfile();
    const account = profile.id ?? profile.email;
    try {
      await Promise.allSettled([
        clearTokens(),
        AsyncStorage.multiRemove([
          "stockup.places." + account,
          "stockup.basketDraft." + account,
          "stockup.basketDraft." + account + ".groceries",
          "stockup.pickupReceipts." + account,
        ]),
      ]);
    } finally {
      setProfile(null);
      setStore(null);
    }
  }, [profile]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setProfile(null);
      setStore(null);
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  /**
   * One place decides what comes next, so no screen has to reason about
   * onboarding order itself.
   */
  /**
   * One place decides what comes next. The role is answered once and lives on
   * the server, so there is nothing local that can disagree with it.
   */
  const onboardingStep: OnboardingStep = useMemo(() => {
    if (!profile) return "choose-role";
    if (!profile.role) return "choose-role";
    if (!profile.profileComplete) return "complete-profile";
    if (profile.role === "MERCHANT" && !profile.hasStore) return "setup-shop";
    return "done";
  }, [profile]);

  // Which side of the app you see follows straight from the account's role.
  const mode: Mode = useMemo(
    () => (profile?.role === "MERCHANT" && profile?.hasStore ? "merchant" : "customer"),
    [profile]
  );

  const refresh = useCallback(async () => { await load(); }, [load]);

  const updateProfile = useCallback(async (details: Parameters<typeof AuthApi.updateProfile>[0]) => {
    const saved = await AuthApi.updateProfile(details);
    setProfile(current => current?.id === saved.id ? {
      ...current, firstName: saved.firstName, lastName: saved.lastName, phone: saved.phone,
      profileComplete: saved.profileComplete,
    } : current);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      booting,
      startupFailed,
      retryStartup,
      signedIn: !!profile,
      profile,
      email: profile?.email ?? null,
      store,
      mode,
      onboardingStep,
      needsPickupSetup,
      finishPickupSetup,
      chooseRole,
      refresh,
      updateProfile,
      signIn,
      signOut,
      deleteProfile,
      merchantProfile:
        profile?.merchantId != null
          ? { merchantId: profile.merchantId, bharosaScore: profile.bharosaScore ?? 0 }
          : null,
      refreshMerchantState: refresh,
    }),
    [booting, startupFailed, retryStartup, profile, store, mode, onboardingStep, needsPickupSetup, finishPickupSetup, chooseRole, refresh, updateProfile, signIn, signOut, deleteProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
