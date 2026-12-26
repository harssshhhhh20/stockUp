import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import * as Location from "expo-location";
import { Text } from "../../components/Text";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { MerchantApi, StoreApi } from "../../api/endpoints";
import { useAuth } from "../../state/AuthContext";
import { useLocation, type Coords } from "../../state/useLocation";
import { ApiError } from "../../api/client";
import { animateLayout, useMotionEnabled } from "../../theme/motion";
import { color, spacing } from "../../theme/tokens";
import { FadeIn } from "../../components/Motion";
import { ShopLocationPicker } from "../../components/AreaSheet";
import { SetupScreen } from "./SetupScreen";

function streetLine(address: Location.LocationGeocodedAddress) {
  const parts = [address.streetNumber, address.street, address.district].filter(
    (part, index, all): part is string => !!part && all.indexOf(part) === index
  );
  return parts.length ? parts.join(", ") : address.name ?? "";
}

export function BecomeMerchantScreen() {
  const toast = useToast();
  const { merchantProfile, profile, refreshMerchantState } = useAuth();
  const { request: requestLocation, requestDetailed } = useLocation(false);
  const motion = useMotionEnabled();
  const { width, fontScale } = useWindowDimensions();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [landmarkOpen, setLandmarkOpen] = useState(false);
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [pin, setPin] = useState<Coords | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const [finding, setFinding] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const registered = useRef(!!merchantProfile);
  const created = useRef(false);
  const inFlight = useRef(false);
  const wideFields = width >= 390 && fontScale <= 1.2;
  const valid = !!name.trim() && !!addressLine1.trim() && !!city.trim() && !!stateName.trim()
    && /^[1-9][0-9]{5}$/.test(postalCode);

  function enterManually() {
    animateLayout(motion);
    setLocationNote("");
    setManual(true);
  }

  async function pinCurrentLocation() {
    if (inFlight.current) return;
    inFlight.current = true;
    setFinding(true);
    setLocationNote("");
    try {
      const here = await requestLocation();
      animateLayout(motion);
      setManual(true);
      if (!here) {
        setLocationNote("Couldn’t get your location. You can enter the address below.");
        return;
      }
      setPin(here);
      try {
        const [found] = await Location.reverseGeocodeAsync(here);
        if (!found) throw new Error("Address unavailable");
        const street = streetLine(found);
        if (street) setAddressLine1(street);
        const locality = found.city ?? found.subregion;
        if (locality) setCity(locality);
        if (found.region) setStateName(found.region);
        if (found.postalCode) setPostalCode(found.postalCode.replace(/[^0-9]/g, "").slice(0, 6));
        setLocationNote("Location pinned. Check the address before opening your shop.");
      } catch {
        setLocationNote("Location pinned. Enter the address customers should use for pickup.");
      }
    } finally {
      inFlight.current = false;
      setFinding(false);
    }
  }

  async function submit() {
    if ((!valid && !created.current) || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (!registered.current) {
        await MerchantApi.register();
        registered.current = true;
      }
      if (!created.current) {
        await StoreApi.create({
          name: name.trim(),
          businessType: "KIRANA",
          addressLine1: addressLine1.trim(),
          addressLine2: addressLine2.trim() || null,
          city: city.trim(),
          state: stateName.trim(),
          postalCode,
          country: "India",
          latitude: pin?.latitude ?? null,
          longitude: pin?.longitude ?? null,
        });
        created.current = true;
      }
      await refreshMerchantState();
      toast("Your shop is live", "positive");
    } catch (e) {
      setError(created.current ? "Your shop was saved. Retry to open your shop dashboard."
        : e instanceof ApiError ? e.fieldErrors[0]?.message ?? e.message : "Couldn’t set up your shop. Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const locked = busy || finding || created.current;
  function continueToLocation() {
    if (name.trim()) setStep(1);
  }

  if (mapOpen) return <ShopLocationPicker
    initial={pin ? { ...pin, address: "" } : null}
    historyKey={`stockup.shop-setup.${profile?.id ?? ""}.recent-searches`}
    requestDevice={requestDetailed}
    onBack={() => setMapOpen(false)}
    onConfirm={place => {
      setPin({ latitude: place.latitude, longitude: place.longitude });
      setAddressLine1(current => current || place.address);
      setLocationNote("Shop location pinned. Check the address customers should use.");
      setManual(true);
      setMapOpen(false);
    }} />;

  return (
    <SetupScreen title={step === 0 ? "Name your shop" : "Set your pickup address"}
      description={step === 0 ? "Use the name customers know from your storefront." : name.trim()}
      steps={["Shop name", "Location"]} current={step}
      onBack={step === 1 && !locked ? () => setStep(0) : undefined}>
      {step === 0 ? (
        <>
          <TextField label="Shop name" placeholder="e.g. Sharma Kirana Store" value={name} onChangeText={setName}
            autoCapitalize="words" returnKeyType="next" onSubmitEditing={continueToLocation} />
          <Button label="Continue to location" onPress={continueToLocation} disabled={!name.trim()} variant="basket" />
        </>
      ) : (
        <>
          {!created.current && (
            <>
              <Text color={color.neutral.inkMuted}>{pin ? "Use your pin if you’re standing at the shop."
                : "At the shop? Use your location to pin the pickup spot and fill what we can."}</Text>
              <Button label={pin ? "Update shop pin" : "Use my current location"} variant="secondary"
                onPress={pinCurrentLocation} loading={finding} disabled={busy} />
              <Button label="Choose shop location on map" variant="secondary" onPress={() => setMapOpen(true)} disabled={locked} />
              {(!manual || pin) && <Pressable accessibilityRole="button" disabled={locked}
                onPress={() => { if (pin) setPin(null); enterManually(); }} style={styles.link}>
                <Text variant="bodySm" weight="bold" color={color.brand[700]}>{pin ? "Use the typed address instead" : "Enter address manually"}</Text>
              </Pressable>}
              {locationNote ? <Text variant="bodySm" color={color.neutral.inkMuted}
                accessibilityLiveRegion="polite">{locationNote}</Text> : null}
              {manual && (
                <FadeIn duration={250} style={styles.fields}>
                  <TextField label="Street address" placeholder="Shop number and street" value={addressLine1}
                    onChangeText={setAddressLine1} autoComplete="address-line1" editable={!locked} />
                  {landmarkOpen ? (
                    <TextField label="Landmark (optional)" placeholder="e.g. Next to the post office" value={addressLine2}
                      onChangeText={setAddressLine2} editable={!locked} />
                  ) : (
                    <Pressable accessibilityRole="button" disabled={locked} style={styles.link} onPress={() => {
                      animateLayout(motion);
                      setLandmarkOpen(true);
                    }}>
                      <Text variant="bodySm" weight="bold" color={color.brand[700]}>Add a pickup landmark</Text>
                    </Pressable>
                  )}
                  <TextField label="City" value={city} onChangeText={setCity} autoCapitalize="words" editable={!locked} />
                  <View style={[styles.fields, wideFields && styles.row]}>
                    <View style={wideFields && styles.state}>
                      <TextField label="State" value={stateName} onChangeText={setStateName} autoCapitalize="words" editable={!locked} />
                    </View>
                    <View style={wideFields && styles.postal}>
                      <TextField label="PIN code" value={postalCode} placeholder="6 digits" autoComplete="postal-code"
                        onChangeText={(value) => setPostalCode(value.replace(/[^0-9]/g, "").slice(0, 6))}
                        keyboardType="number-pad" editable={!locked} />
                    </View>
                  </View>
                </FadeIn>
              )}
            </>
          )}
          {error ? <Text variant="bodySm" accessibilityLiveRegion="polite" color={color.status.urgent.strong}>{error}</Text> : null}
          {(manual || created.current) && <Button label={created.current ? "Open dashboard" : "Open my shop"}
            onPress={submit} variant="basket" loading={busy} disabled={(!valid && !created.current) || finding} />}
        </>
      )}
    </SetupScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: spacing.sm },
  link: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center" },
  row: { flexDirection: "row" },
  state: { flex: 1, minWidth: 0 },
  postal: { flexBasis: 100, minWidth: 0 },
});
