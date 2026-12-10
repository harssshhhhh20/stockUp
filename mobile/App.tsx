import React from "react";
import { StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import {
  Baloo2_500Medium,
  Baloo2_600SemiBold,
  Baloo2_700Bold,
  Baloo2_800ExtraBold,
} from "@expo-google-fonts/baloo-2";
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
} from "@expo-google-fonts/manrope";
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import { ShoppingAreaProvider } from "./src/state/ShoppingArea";
import { AuthProvider } from "./src/state/AuthContext";
import { ToastProvider } from "./src/components/Toast";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { LaunchAnimation } from "./src/components/LaunchAnimation";
import { color } from "./src/theme/tokens";

export default function App() {
  const [fontsLoaded] = useFonts({
    Baloo2_500Medium,
    Baloo2_600SemiBold,
    Baloo2_700Bold,
    Baloo2_800ExtraBold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
    JetBrainsMono_700Bold,
  });

  return (
    <SafeAreaProvider>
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
