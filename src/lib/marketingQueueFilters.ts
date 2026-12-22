import type { MarketingRequest, MarketingRequestStatus } from "../types/marketing";

export const ALL_QUEUE_FILTER = "__all__";

export type QueueDateField = "submitted" | "due" | "packed" | "shipped";

export interface PackingPortalFilters {
  requester: string;
  purpose: string;
  status: MarketingRequestStatus | typeof ALL_QUEUE_FILTER;
  dateField: QueueDateField;
  dateFrom: string;
  dateTo: string;
  keyword: string;
}

export type ActiveQueueFilters = PackingPortalFilters;

export const PACKING_STATUS_OPTIONS: Array<{ value: MarketingRequestStatus; label: string }> = [
  { value: "pending", label: "Pending" },
  { value: "packed", label: "Packed" },
  { value: "shipped", label: "Shipped" },
  { value: "cancelled", label: "Cancelled" },
];

export const PACKING_DATE_FIELD_OPTIONS: Array<{ value: QueueDateField; label: string }> = [
  { value: "submitted", label: "Submitted date" },
  { value: "due", label: "Due date" },
  { value: "packed", label: "Packed date" },
  { value: "shipped", label: "Shipped date" },
];

export function defaultPackingPortalFilters(): PackingPortalFilters {
  return {
    requester: ALL_QUEUE_FILTER,
    purpose: ALL_QUEUE_FILTER,
    status: ALL_QUEUE_FILTER,
    dateField: "submitted",
    dateFrom: "",
    dateTo: "",
    keyword: "",
  };
}

export function defaultActiveQueueFilters(): PackingPortalFilters {
  return defaultPackingPortalFilters();
}

export function hasPackingPortalFilters(filters: PackingPortalFilters): boolean {
  return (
    filters.requester !== ALL_QUEUE_FILTER ||
    filters.purpose !== ALL_QUEUE_FILTER ||
    filters.status !== ALL_QUEUE_FILTER ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    Boolean(filters.keyword.trim())
  );
}

export function hasActiveQueueFilters(filters: PackingPortalFilters): boolean {
  return hasPackingPortalFilters(filters);
}

function startOfFilterDay(value: string): number | null {
  if (!value) return null;
  return new Date(`${value}T00:00:00`).getTime();
}

function endOfFilterDay(value: string): number | null {
  if (!value) return null;
  return new Date(`${value}T23:59:59.999`).getTime();
}

function requestDateValue(req: MarketingRequest, field: QueueDateField): number | null {
  if (field === "due") {
    if (!req.due_date) return null;
    return new Date(`${req.due_date}T12:00:00`).getTime();
  }
  if (field === "packed") {
    if (!req.packed_at) return null;
    return new Date(req.packed_at).getTime();
  }
  if (field === "shipped") {
    if (!req.shipped_at) return null;
    return new Date(req.shipped_at).getTime();
  }
  return new Date(req.created_at).getTime();
}

function matchesKeyword(req: MarketingRequest, keyword: string): boolean {
  const term = keyword.trim().toLowerCase();
  if (!term) return true;

  const haystack = [
    req.recipient_name,
    req.barcode,
    req.requested_by_name,
    req.requested_by_email,
    req.requested_by_division ?? "",
    req.request_purpose ?? "",
    req.notes ?? "",
    req.city,
    req.state,
    req.postal_code,
    req.preferred_courier ?? "",
    req.packed_by ?? "",
    req.shipped_by ?? "",
    req.actual_shipping_label ?? "",
    req.status,
    ...(req.items ?? []).flatMap((item) => [
      item.product_name,
      item.sku ?? "",
      item.product_barcode ?? "",
    ]),
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(term);
}

export function buildPackingPortalFilterOptions(requests: MarketingRequest[]) {
  const requesters = new Map<string, string>();
  const purposes = new Map<string, string>();

  for (const req of requests) {
    requesters.set(req.requested_by_email, req.requested_by_name);
    const key = req.request_purpose?.trim() || "";
    purposes.set(key, key || "No purpose assigned");
  }

  return {
    requesters: [...requesters.entries()]
      .map(([email, name]) => ({ email, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    purposes: [...purposes.entries()]
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  };
}

export function buildActiveQueueFilterOptions(requests: MarketingRequest[]) {
  return buildPackingPortalFilterOptions(requests);
}

export function filterPackingPortalRequests(
  requests: MarketingRequest[],
  filters: PackingPortalFilters
): MarketingRequest[] {
  const fromTs = startOfFilterDay(filters.dateFrom);
  const toTs = endOfFilterDay(filters.dateTo);

  return requests.filter((req) => {
    if (filters.requester !== ALL_QUEUE_FILTER && req.requested_by_email !== filters.requester) {
      return false;
    }

    const purposeKey = req.request_purpose?.trim() || "";
    if (filters.purpose !== ALL_QUEUE_FILTER && purposeKey !== filters.purpose) {
      return false;
    }

    if (filters.status !== ALL_QUEUE_FILTER && req.status !== filters.status) {
      return false;
    }

    if (fromTs !== null || toTs !== null) {
      const value = requestDateValue(req, filters.dateField);
      if (value === null) return false;
      if (fromTs !== null && value < fromTs) return false;
      if (toTs !== null && value > toTs) return false;
    }

    return matchesKeyword(req, filters.keyword);
  });
}

export function filterActiveQueueRequests(
  requests: MarketingRequest[],
  filters: PackingPortalFilters
): MarketingRequest[] {
  return filterPackingPortalRequests(requests, filters);
}
