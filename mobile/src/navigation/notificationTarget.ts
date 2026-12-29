import type { NotificationType } from "../api/types";
type Target = { name: string; params: Record<string,string> };
export function notificationTarget(type: NotificationType, id: string, merchant: boolean): Target | null {
  if (!id) return null;
  switch (type) {
    case "BASKET_BROADCASTED": return merchant ? {name:"RespondToRequest",params:{recipientId:id}} : null;
    case "OFFER_SUBMITTED": return merchant ? null : {name:"BasketDetail",params:{basketId:id}};
    case "RESERVATION_COMPLETED":
    case "RESERVATION_CANCELLED":
    case "RESERVATION_EXPIRED": return {name:merchant ? "MerchantReservationDetail" : "OrderDetail",params:{reservationId:id}};
    case "PICKUP_UPDATE":
    case "RESERVATION_CREATED":
    case "RESERVATION_ACTIVATED": return {name:merchant ? "MerchantReservationDetail" : "ReservationDetail",params:{reservationId:id}};
    default: return null;
  }
}
