import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Manrope_400Regular } from "@expo-google-fonts/manrope/400Regular";
import { Manrope_600SemiBold } from "@expo-google-fonts/manrope/600SemiBold";
import { Manrope_700Bold } from "@expo-google-fonts/manrope/700Bold";
import { Manrope_800ExtraBold } from "@expo-google-fonts/manrope/800ExtraBold";
import { JetBrainsMono_500Medium } from "@expo-google-fonts/jetbrains-mono/500Medium";
import { JetBrainsMono_600SemiBold } from "@expo-google-fonts/jetbrains-mono/600SemiBold";
import { JetBrainsMono_700Bold } from "@expo-google-fonts/jetbrains-mono/700Bold";
import { useWelcomeState } from "./src/state/WelcomeState";
import { ShoppingAreaProvider } from "./src/state/ShoppingArea";
import { AuthProvider, useAuth } from "./src/state/AuthContext";
import { ToastProvider } from "./src/components/Toast";
import { LaunchAnimation } from "./src/components/LaunchAnimation";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { BrandLogo } from "./src/components/BrandLogo";
import { Button } from "./src/components/Button";
import { Text } from "./src/components/Text";
import { Screen } from "./src/components/Screen";
import { color, spacing } from "./src/theme/tokens";

const webFocusStyles = `
  :is(a, button, input, textarea, select, [role="button"], [role="tab"], [tabindex="0"]):focus-visible {
    outline: 2px solid ${color.brand[600]};
    outline-offset: 2px;
  }
`;

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
    JetBrainsMono_700Bold,
    Manrope_400Regular,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  return (
    <SafeAreaProvider>
      {Platform.OS === "web" && React.createElement("style", null, webFocusStyles)}
      <SafeAreaView edges={["left", "right"]} style={styles.screen}>
        <ToastProvider>
          <AuthProvider>
            <StatusBar style="dark" />
            <AppLaunch fontsReady={fontsLoaded || !!fontError} />
          </AuthProvider>
        </ToastProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function AppLaunch({ fontsReady }: { fontsReady: boolean }) {
  const { booting, signedIn, startupFailed, retryStartup } = useAuth();
  const { showWelcome, markPresented } = useWelcomeState(signedIn, booting);
  const routingReady = fontsReady && showWelcome !== null;
  return <LaunchAnimation ready={routingReady && !booting}>
    {startupFailed ? <Screen>
      <View style={styles.recovery}>
        <BrandLogo size={42} launchTarget variant="lockup" />
        <Text variant="h1" accessibilityRole="header">Couldn’t connect to StockUp</Text>
        <Text color={color.neutral.inkMuted}>Check your connection and try again.</Text>
        <Button label="Try again" variant="basket" compactLoading loading={booting} onPress={retryStartup} />
      </View>
    </Screen> : <ShoppingAreaProvider><RootNavigator fontsReady={routingReady} showWelcome={showWelcome === true} onWelcomePresented={markPresented} /></ShoppingAreaProvider>}
  </LaunchAnimation>;
}

const styles = StyleSheet.create({
  recovery: { gap: spacing.md, width: "100%", maxWidth: 420, alignSelf: "center" },
  screen: { flex: 1, backgroundColor: color.neutral.background },
});
