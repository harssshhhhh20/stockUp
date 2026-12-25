import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

export function selectionFeedback() {
  if (Platform.OS === "ios" || Platform.OS === "android") {
    void Haptics.selectionAsync().catch(() => {});
  }
}

export function confirmationFeedback() {
  if (Platform.OS === "ios" || Platform.OS === "android") {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }
}
