import React from "react";
import { StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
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
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
    JetBrainsMono_700Bold,
    PlusJakartaSans_Medium: require("./assets/customer-home/PlusJakartaSans-Medium.ttf"),
    PlusJakartaSans_SemiBold: require("./assets/customer-home/PlusJakartaSans-SemiBold.ttf"),
    PlusJakartaSans_Bold: require("./assets/customer-home/PlusJakartaSans-Bold.ttf"),
    PlusJakartaSans_ExtraBold: require("./assets/customer-home/PlusJakartaSans-ExtraBold.ttf"),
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
