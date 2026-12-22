export type MarketingRequestStatus = "pending" | "packed" | "shipped" | "cancelled";

export const MARKETING_COURIER_OPTIONS = [
  "Instant",
  "Same Day",
  "Regular",
  "Kargo",
  "Rayspeed",
  "UPS",
  "DHL",
  "FedEx",
] as const;

export type MarketingCourier = (typeof MARKETING_COURIER_OPTIONS)[number];

/** Couriers where fulfillment records the carrier label / tracking after dispatch. */
export const MARKETING_COURIERS_WITH_SHIPPING_LABEL = [
  "Regular",
  "Kargo",
  "Rayspeed",
  "UPS",
  "DHL",
  "FedEx",
] as const satisfies readonly MarketingCourier[];

export function courierNeedsActualShippingLabel(
  courier: MarketingCourier | null | undefined
): boolean {
  if (!courier) return false;
  return (MARKETING_COURIERS_WITH_SHIPPING_LABEL as readonly string[]).includes(courier);
}

/** Indonesia domestic couriers bookable via Biteship. */
export const BITESHIP_MARKETING_COURIERS = [
  "Instant",
  "Same Day",
  "Regular",
  "Kargo",
] as const satisfies readonly MarketingCourier[];

export function isIndonesiaDestination(country: string | null | undefined): boolean {
  const normalized = (country ?? "").trim().toLowerCase();
  return normalized === "indonesia" || normalized === "id";
}

export function isBiteshipEligibleCourier(
  courier: MarketingCourier | null | undefined
): boolean {
  if (!courier) return true;
  return (BITESHIP_MARKETING_COURIERS as readonly string[]).includes(courier);
}

export function canBookWithBiteship(request: {
  status: MarketingRequestStatus;
  country: string;
  preferred_courier: MarketingCourier | null;
  biteship_order_id?: string | null;
}): boolean {
  if (request.status !== "packed") return false;
  if (request.biteship_order_id) return false;
  if (!isIndonesiaDestination(request.country)) return false;
  return isBiteshipEligibleCourier(request.preferred_courier);
}

/** Biteship booked but still in the active queue until the carrier label is printed and completed. */
export function isBiteshipBookedPendingShip(request: {
  status: MarketingRequestStatus;
  biteship_order_id?: string | null;
}): boolean {
  return request.status === "packed" && !!request.biteship_order_id?.trim();
}

/** Shipment has enough Biteship data to pull live tracking scans. */
export function canTrackWithBiteship(request: {
  biteship_order_id?: string | null;
  actual_shipping_label?: string | null;
  biteship_courier_company?: string | null;
}): boolean {
  if (request.biteship_order_id?.trim()) return true;
  return !!(
    request.actual_shipping_label?.trim() && request.biteship_courier_company?.trim()
  );
}

export type MarketingUserRole = "requester" | "fulfillment" | "admin";

export const REQUESTER_DIVISIONS = [
  "Marketing",
  "R&D",
  "Leadership",
  "Operations",
  "Other",
] as const;

export type RequesterDivision = (typeof REQUESTER_DIVISIONS)[number];

export interface MarketingChatParticipant {
  email: string;
  display_name: string;
  role: MarketingUserRole;
  division: RequesterDivision;
  handle: string;
}

export interface MarketingRequestMessage {
  id: string;
  request_id: string;
  author_email: string;
  author_name: string;
  author_role: MarketingUserRole | "marketing";
  body: string;
  created_at: string;
}

export interface MarketingChatNotification {
  messageId: string;
  requestId: string;
  authorName: string;
  authorEmail: string;
  body: string;
  createdAt: string;
  recipientName: string;
  barcode: string;
  mentionsYou: boolean;
  isOnYourRequest: boolean;
}

export interface MarketingUser {
  id: string;
  email: string;
  display_name: string;
  active: boolean;
}

export interface MarketingSession {
  email: string;
  displayName: string;
  role: MarketingUserRole;
  division: RequesterDivision;
}

export interface MarketingRequestItem {
  id?: string;
  request_id?: string;
  product_barcode: string | null;
  sku?: string | null;
  product_name: string;
  qty: number;
  rsp?: number | null;
}

export interface MarketingRequest {
  id: string;
  barcode: string;
  status: MarketingRequestStatus;
  requested_by_email: string;
  requested_by_name: string;
  requested_by_division: string | null;
  recipient_name: string;
  recipient_phone: string | null;
  due_date: string | null;
  preferred_courier: MarketingCourier | null;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  notes: string | null;
  request_purpose: string | null;
  packed_by: string | null;
  packed_at: string | null;
  shipped_by: string | null;
  shipped_at: string | null;
  actual_shipping_label: string | null;
  actual_shipping_label_at: string | null;
  actual_shipping_label_by: string | null;
  biteship_order_id: string | null;
  biteship_courier_company: string | null;
  biteship_courier_type: string | null;
  biteship_waybill_url: string | null;
  biteship_status: string | null;
  biteship_status_updated_at: string | null;
  created_at: string;
  items?: MarketingRequestItem[];
}

export interface NewMarketingRequestInput {
  recipient_name: string;
  recipient_phone: string;
  due_date: string;
  preferred_courier: MarketingCourier;
  address_line1: string;
  address_line2?: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  notes?: string;
  request_purpose?: string;
  items: { product_barcode?: string; sku?: string; product_name: string; qty: number; rsp?: number | null }[];
}
