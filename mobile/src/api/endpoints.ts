import { Platform } from "react-native";
import { File } from "expo-file-system";
import { api } from "./client";
import {
  AppNotification,
  AuthResponse,
  BharosaResponse,
  BasketCategory,
  BasketDetails,
  BasketHistoryItem,
  BasketItemUnit,
  BasketTargetMode,
  BroadcastRecipientSummary,
  MerchantOfferItemStatus,
  MerchantOfferSummary,
  MerchantProfileResponse,
  Page,
  FeedbackResponse,
  MenuImage,
  MerchantStats,
  NearbyStore,
  OrderDetail,
  Reservation,
  ReservationStatus,
  StoreFeedbackSummary,
  StoreResponse,
  UserProfile,
} from "./types";

// ---- Auth ----
// An idle Render Free service can take about a minute to wake.
const OTP_REQUEST_TIMEOUT_MS = 75_000;
export const AuthApi = {
  requestOtp: (email: string) => api.post<string>("/api/v1/auth/request-otp", { email }, false, OTP_REQUEST_TIMEOUT_MS),
  verifyOtp: (email: string, otp: string) =>
    api.post<AuthResponse>("/api/v1/auth/verify-otp", { email, otp }, false, OTP_REQUEST_TIMEOUT_MS),
  me: () => api.get<UserProfile>("/api/v1/users/me"),
  deleteProfile: () => api.delete<void>("/api/v1/users/me"),
  /** The one-time fork. Rejected by the server if already answered. */
  chooseRole: (role: "CUSTOMER" | "MERCHANT") =>
    api.post<UserProfile>("/api/v1/users/me/role", { role }),
  updateProfile: (payload: { firstName: string; lastName?: string | null; phone: string }) =>
    api.patch<UserProfile>("/api/v1/users/me", payload),
};

// ---- Merchant / Store ----
export const MerchantApi = {
  register: () => api.post<void>("/api/v1/merchant/register", {}),
  me: () => api.get<MerchantProfileResponse | null>("/api/v1/merchant/me"),
};

export const StoreApi = {
  availability: (mode: "OPEN" | "PAUSE_30_MINUTES" | "PAUSE_UNTIL_REOPENED") =>
    api.patch<void>(`/api/v1/stores/me/availability?mode=${mode}`),
  create: (payload: {
    name: string;
    businessType: string;
    addressLine1: string;
    addressLine2?: string | null;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    /** Null when the address was typed: the server looks it up instead. */
    latitude: number | null;
    longitude: number | null;
  }) => api.post<void>("/api/v1/stores", payload),
  me: () => api.get<StoreResponse | null>("/api/v1/stores/me"),
  menuImages: (storeId: string) =>
    api.get<MenuImage[]>(`/api/v1/stores/${storeId}/menu-images`),
  /** `uri` is a local file (from the picker, after resizing). One page per call. */
  uploadMenuImage: async (uri: string) => {
    const form = new FormData();
    if (Platform.OS === "web") {
      form.append("file", await (await fetch(uri)).blob(), "menu.jpg");
    } else {
      // Not React Native's {uri, name, type} descriptor: Expo replaces the
      // global fetch, and its FormData only accepts real file objects —
      // a descriptor makes the upload throw before it is ever sent.
      form.append("file", new File(uri) as unknown as Blob);
    }
    return api.upload<MenuImage>("/api/v1/stores/me/menu-images", form);
  },
  deleteMenuImage: (imageId: string) =>
    api.delete<void>(`/api/v1/stores/me/menu-images/${imageId}`),
};

// ---- Baskets ----
export const BasketApi = {
  create: (payload: {
    category: BasketCategory;
    targetMode: BasketTargetMode;
    searchRadiusMeters?: number;
    basketLatitude: number;
    basketLongitude: number;
    items: {
      productName: string;
      quantity: number;
      unit: BasketItemUnit;
      brand?: string | null;
      notes?: string | null;
    }[];
    storeIds?: string[];
  }) => api.post<{ basketId: string }>("/api/v1/baskets", payload),
  history: () => api.get<BasketHistoryItem[]>("/api/v1/baskets"),
  detail: (basketId: string) => api.get<BasketDetails>(`/api/v1/baskets/${basketId}`),
};

// ---- Broadcasts ----
export const BroadcastApi = {
  markViewed: (broadcastRecipientId: string) =>
    api.post<void>("/api/v1/broadcasts/view", { broadcastRecipientId }),
  mine: () => api.get<BroadcastRecipientSummary[]>("/api/v1/broadcasts/mine"),
};

// ---- Merchant offers ----
export const MerchantOfferApi = {
  submit: (payload: {
    quotedTotal?: number;
    broadcastRecipientId: string;
    responses: {
      basketItemId: string;
      status: MerchantOfferItemStatus;
      availableQuantity?: number;
    }[];
  }) => api.post<{ merchantOfferId: string }>("/api/v1/merchant-offers", payload),
  forBasket: (basketId: string) =>
    api.get<MerchantOfferSummary[]>(`/api/v1/merchant-offers/basket/${basketId}`),
};

// ---- Reservations ----
export const ReservationApi = {
  preparation: (id: string, minutes: number) => api.post<void>(`/api/v1/reservations/${id}/preparation?minutes=${minutes}`),
  report: (id: string, outcome: import("./types").PickupReport) => api.post<void>(`/api/v1/reservations/${id}/missed-pickup?outcome=${outcome}`),
  reserve: (merchantOfferId: string) =>
    api.post<Reservation>(`/api/v1/reservations?merchantOfferId=${merchantOfferId}`),
  /** Omit `status` for every reservation regardless of state — the All filter. */
  list: (status: ReservationStatus | null, page = 0, size = 20) =>
    api.get<Page<Reservation>>("/api/v1/reservations", {
      status: status ?? undefined,
      page,
      size,
    }),
  detail: (id: string) => api.get<Reservation>(`/api/v1/reservations/${id}`),
  cancel: (id: string, reason: string) =>
    api.post<Reservation>(`/api/v1/reservations/${id}/cancel`, { reason }),
  complete: (id: string, otp: string) =>
    api.post<Reservation>(`/api/v1/reservations/${id}/complete`, { otp }),
};

// ---- Notifications ----
export const NotificationApi = {
  list: (page = 0, size = 20) =>
    api.get<Page<AppNotification>>("/api/v1/notifications", { page, size }),
  unreadCount: () => api.get<{ unreadCount: number }>("/api/v1/notifications/unread-count"),
  markRead: (id: string) => api.post<AppNotification>(`/api/v1/notifications/${id}/read`),
};

// ---- Bharosa ----
export const BharosaApi = {
  forStore: (storeId: string) =>
    api.get<BharosaResponse>(`/api/v1/bharosa/store/${storeId}`),
};

// ---- Feedback ----
export const FeedbackApi = {
  submit: (
    reservationId: string,
    payload: {
      stars: number;
      repliedFast?: boolean | null;
      readyOnTime?: boolean | null;
      stockAccurate?: boolean | null;
      comment?: string | null;
    }
  ) => api.post<FeedbackResponse>(`/api/v1/feedback/reservation/${reservationId}`, payload),
  forReservation: (reservationId: string) =>
    api.get<FeedbackResponse | null>(`/api/v1/feedback/reservation/${reservationId}`),
  forStore: (storeId: string, limit = 10) =>
    api.get<StoreFeedbackSummary>(`/api/v1/feedback/store/${storeId}`, { limit }),
};

// ---- Order history ----
export const OrderApi = {
  detail: (reservationId: string) =>
    api.get<OrderDetail>(`/api/v1/orders/${reservationId}`),
  merchantStats: (windowDays = 30) =>
    api.get<MerchantStats>("/api/v1/orders/merchant/stats", { windowDays }),
};

// ---- Discovery ----
export const DiscoveryApi = {
  nearby: (latitude: number, longitude: number, radiusMeters = 5000) =>
    api.get<NearbyStore[]>("/api/v1/discovery/stores", {
      latitude,
      longitude,
      radiusMeters,
    }),
};
