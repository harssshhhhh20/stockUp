import React from "react";
import { Platform, useWindowDimensions } from "react-native";
import { type ParamListBase, NavigationContainer, DefaultTheme, useNavigationContainerRef, CommonActions } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useAuth } from "../state/AuthContext";
import { notificationTarget } from "./notificationTarget";
import type { NotificationType, OrderDetail } from "../api/types";
import { useNotificationTaps, usePushNotifications } from "../state/usePushNotifications";
import { WelcomeScreen } from "../screens/auth/WelcomeScreen";
import { SignInScreen } from "../screens/auth/SignInScreen";
import { BasketsScreen } from "../screens/customer/BasketsScreen";
import { CreateBasketScreen } from "../screens/customer/CreateBasketScreen";
import { BasketDetailScreen } from "../screens/customer/BasketDetailScreen";
import { ReservationDetailScreen } from "../screens/customer/ReservationDetailScreen";
import { RequestsScreen } from "../screens/merchant/RequestsScreen";
import { RespondToRequestScreen } from "../screens/merchant/RespondToRequestScreen";
import { MerchantReservationDetailScreen } from "../screens/merchant/MerchantReservationDetailScreen";
import { ReservationsScreen } from "../screens/shared/ReservationsScreen";
import { NotificationsScreen } from "../screens/shared/NotificationsScreen";
import { MerchantAccountScreen, MerchantAccountDetailScreen } from "../screens/merchant/MerchantAccountScreen";
import { ProfileScreen } from "../screens/shared/ProfileScreen";
import { OrderDetailScreen } from "../screens/shared/OrderDetailScreen";
import { RateOrderScreen } from "../screens/customer/RateOrderScreen";
import { PickShopsScreen } from "../screens/customer/PickShopsScreen";
import { StoreMenuScreen } from "../screens/customer/StoreMenuScreen";
import { BecomeMerchantScreen } from "../screens/onboarding/BecomeMerchantScreen";
import { ChooseRoleScreen, WelcomeRoleScreen } from "../screens/onboarding/ChooseRoleScreen";
import { PickupSetupScreen } from "../screens/onboarding/PickupSetupScreen";
import { CompleteProfileScreen } from "../screens/onboarding/CompleteProfileScreen";
import { HomeScreen } from "../screens/customer/HomeScreen";
import { ShopsScreen } from "../screens/customer/ShopsScreen";
import { MerchantHomeScreen } from "../screens/merchant/MerchantHomeScreen";
import { StockUpTabBar } from "../components/StockUpTabBar";
import { FrostedScreen } from "../components/FrostedScreen";
import { color } from "../theme/tokens";
import { motionTokens, useMotionEnabled } from "../theme/motion";
import { ReceiptOverlayHost } from "../components/ReceiptOverlay";
import { PickupCompletionReceipts } from "../components/PickupCompletionReceipts";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: color.neutral.background,
    card: color.neutral.surface,
    border: color.neutral.border,
    primary: color.brand[500],
    text: color.neutral.ink,
  },
};

function Tabs() {
  const { mode } = useAuth();
  const { width } = useWindowDimensions();
  const motion = useMotionEnabled();
  const isMerchant = mode === "merchant";
  const sidebar = width >= 960;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarPosition: sidebar ? "left" : "bottom",
        sceneStyle: { backgroundColor: "transparent" },
        // A zero-duration fade keeps retained web tabs transparent when unfocused.
        animation: motion || Platform.OS === "web" ? "fade" : "none",
        transitionSpec: { animation: "timing", config: { duration: motion ? motionTokens.navigation : 0 } },
      }}
      tabBar={props => <StockUpTabBar {...props} sidebar={sidebar} />}
    >
      {isMerchant ? (
        <Tab.Screen name="Shop" component={MerchantHomeScreen} />
      ) : (
        <Tab.Screen name="Home" component={HomeScreen} />
      )}
      {!isMerchant && <Tab.Screen name="Shops" component={ShopsScreen} />}
      {isMerchant ? (
        <Tab.Screen name="Requests" component={RequestsScreen} />
      ) : (
        <Tab.Screen name="Lists" component={BasketsScreen} />
      )}
      <Tab.Screen
        name="Orders"
        component={ReservationsScreen}
        options={{ tabBarLabel: isMerchant ? "Pickups" : "Orders" }}
      />
      <Tab.Screen name="Updates" component={NotificationsScreen} />
      <Tab.Screen name="You" component={isMerchant ? MerchantAccountScreen : ProfileScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator({ fontsReady, showWelcome, onWelcomePresented }: {
  fontsReady: boolean; showWelcome: boolean; onWelcomePresented: () => void;
}) {
  const { booting, signedIn, onboardingStep, mode, profile, needsPickupSetup } = useAuth();
  const motion = useMotionEnabled();
  const navigation = useNavigationContainerRef<ParamListBase>();
  const [ready,setReady] = React.useState(false);
  const [welcomeCurrent, setWelcomeCurrent] = React.useState(false);
  const syncWelcome = () => setWelcomeCurrent(navigation.getCurrentRoute()?.name === "Welcome");
  const rateReceipt = React.useCallback((order: OrderDetail) => {
    if (navigation.isReady()) navigation.dispatch(CommonActions.navigate("RateOrder", {
      reservationId: order.reservationId, storeName: order.storeName,
    }));
  }, [navigation]);
  const tapped = React.useCallback((data: Record<string,unknown>)=>{
    if (data.recipientId && data.recipientId !== profile?.id) return;
    if (typeof data.referenceId !== "string" || typeof data.type !== "string") return;
    const target = notificationTarget(data.type as NotificationType,data.referenceId,mode==="merchant");
    if (target && navigation.isReady()) navigation.dispatch(CommonActions.navigate(target.name,target.params));
  },[navigation,mode,profile?.id]);
  useNotificationTaps(ready && signedIn && onboardingStep==="done",tapped);
  // Register for push once signed in; failures are silent by design.
  usePushNotifications(signedIn);

  if (booting || !fontsReady) return null;

  return (
    <NavigationContainer ref={navigation} onReady={() => { setReady(true); syncWelcome(); }} onStateChange={syncWelcome} theme={navTheme}>
      <ReceiptOverlayHost key={profile?.id ?? "signed-out"}>
      <PickupCompletionReceipts account={ready && signedIn && onboardingStep === "done" && !needsPickupSetup && mode !== "merchant" ? profile?.id : undefined}
        onRate={rateReceipt}>
      <Stack.Navigator screenLayout={({ children }) => (
        <FrostedScreen>{children}</FrostedScreen>
      )} screenOptions={{
        headerShown: false,
        animation: motion ? "fade" : "none",
        animationDuration: motionTokens.navigation,
        animationTypeForReplace: "push",
      }}>
        {!signedIn ? (
          <>
            {(showWelcome || welcomeCurrent) && <Stack.Screen name="Welcome">
              {() => <WelcomeScreen onPresented={onWelcomePresented} />}
            </Stack.Screen>}
            <Stack.Screen name="SignIn" component={SignInScreen}
              options={{ animation: motion ? "slide_from_right" : "none", animationDuration: 260 }} />
            <Stack.Screen name="WelcomeRole" component={WelcomeRoleScreen}
              options={{ animation: motion ? "slide_from_right" : "none", animationDuration: 260 }} />

          </>
        ) : onboardingStep === "choose-role" ? (
          <Stack.Screen name="ChooseRole" component={ChooseRoleScreen} />
        ) : onboardingStep === "complete-profile" ? (
          <Stack.Screen name="CompleteProfile" component={CompleteProfileScreen} />
        ) : onboardingStep === "setup-shop" ? (
          <Stack.Screen name="SetupShop" component={BecomeMerchantScreen} />
        ) : needsPickupSetup && mode !== "merchant" ? (
          <Stack.Screen name="PickupSetup" component={PickupSetupScreen} />
        ) : (
          <>
            <Stack.Screen name="Tabs" component={Tabs} />
            {mode === "merchant" && <Stack.Screen name="MerchantAccountDetail" component={MerchantAccountDetailScreen} />}
            <Stack.Screen name="CreateBasket" component={CreateBasketScreen} />
            <Stack.Screen name="BasketDetail" component={BasketDetailScreen} />
            <Stack.Screen name="ReservationDetail" component={ReservationDetailScreen} />
      <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
      <Stack.Screen name="RateOrder" component={RateOrderScreen} />
      <Stack.Screen name="PickShops" component={PickShopsScreen} />
            <Stack.Screen name="StoreMenu" component={StoreMenuScreen} />
            {mode === "merchant" && <>
              <Stack.Screen name="RespondToRequest" component={RespondToRequestScreen} />
              <Stack.Screen name="MerchantReservationDetail" component={MerchantReservationDetailScreen} />
            </>}
          </>
        )}
      </Stack.Navigator>
      </PickupCompletionReceipts>
      </ReceiptOverlayHost>
    </NavigationContainer>
  );
}
