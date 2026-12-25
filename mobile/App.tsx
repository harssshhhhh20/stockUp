import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { DMSans_500Medium } from "@expo-google-fonts/dm-sans/500Medium";
import { DMSans_600SemiBold } from "@expo-google-fonts/dm-sans/600SemiBold";
import { DMSans_700Bold } from "@expo-google-fonts/dm-sans/700Bold";
import { Manrope_800ExtraBold } from "@expo-google-fonts/manrope/800ExtraBold";
import { JetBrainsMono_500Medium } from "@expo-google-fonts/jetbrains-mono/500Medium";
import { JetBrainsMono_600SemiBold } from "@expo-google-fonts/jetbrains-mono/600SemiBold";
import { JetBrainsMono_700Bold } from "@expo-google-fonts/jetbrains-mono/700Bold";
import { ShoppingAreaProvider } from "./src/state/ShoppingArea";
import { AuthProvider } from "./src/state/AuthContext";
import { ToastProvider } from "./src/components/Toast";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { LaunchAnimation } from "./src/components/LaunchAnimation";
import { color } from "./src/theme/tokens";

const webFocusStyles = `
  :is(a, button, input, textarea, select, [role="button"], [role="tab"], [tabindex="0"]):focus-visible {
    outline: 2px solid ${color.brand[600]};
    outline-offset: 2px;
  }
`;

export default function App() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
    JetBrainsMono_700Bold,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    Manrope_800ExtraBold,
  });

  return (
    <SafeAreaProvider>
      {Platform.OS === "web" && React.createElement("style", null, webFocusStyles)}
      <SafeAreaView edges={["left", "right"]} style={styles.screen}>
        {fontsLoaded && <ToastProvider>
          <AuthProvider>
            <StatusBar style="dark" />
            <ShoppingAreaProvider><RootNavigator /></ShoppingAreaProvider>
          </AuthProvider>
        </ToastProvider>}
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <LaunchAnimation ready={fontsLoaded} />
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.neutral.background },
});
