// Track order — customer lookup against the Render admin API.
// Ported from the admin storefront (admin-settings-work/src/pages/
// TrackOrderPage.tsx + src/types/ecommerce.ts). The shop has no device
// token of its own, so only the code + registered-phone verification
// path is used here; the server requires the phone to match the order
// (POST /api/orders/track, rate-limited 15/10 min/IP) and returns a
// masked DTO — no full phone, no staff data. Cancel uses the
// 15-minute action token the track call returns.
// CORS to Render is live (verified 2026-11-29), so these POSTs reach
// the admin from the Vercel origin. Render free sleeps, so the calls
// get a 30s timeout (a cold start takes ~25s; checkout uses 30s too)
// and surface a plain network error on abort.

import { RENDER_ORIGIN, getPreviewToken } from '../siteSettings';

export type OrderStatus =
  | 'NEW'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURNED';

export type PaymentMethod = 'COD' | 'BKASH' | 'NAGAD';

export type PaymentStatus =
  | 'UNPAID_COD'
  | 'PENDING_VERIFICATION'
  | 'VERIFIED'
  | 'REJECTED';

export type RefundStatus = 'NONE' | 'PENDING' | 'REFUNDED' | 'NOT_APPLICABLE';

export type CancellationSource = 'CUSTOMER' | 'ADMIN' | 'MANAGER';

export interface TrackedOrderItem {
  id: number;
  productId: number;
  productSlug: string;
  productName: string;
  productImage: string;
  colorName: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface TrackedTimelineEvent {
  id: number;
  action: string;
  previousStatus: OrderStatus | null;
  newStatus: OrderStatus | null;
  actorType: 'CUSTOMER' | 'STAFF' | 'SYSTEM';
  note: string | null;
  createdAt: string;
}

export interface CustomerTrackedOrder {
  orderCode: string;
  customerName: string;
  maskedPhone: string;
  deliveryAddress: string;
  district: string;
  orderNotes: string | null;
  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  refundStatus: RefundStatus;
  canCancel: boolean;
  cancellationBlockedReason: 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'RETURNED' | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  cancellationSource: CancellationSource | null;
  createdAt: string;
  updatedAt: string;
  items: TrackedOrderItem[];
  timeline: TrackedTimelineEvent[];
}

export type TrackErrorKind = 'not-found' | 'rate-limited' | 'validation' | 'network';

export interface TrackResult {
  order: CustomerTrackedOrder;
  actionToken: string;
}

const FETCH_TIMEOUT_MS = 30000;

async function postJson<T>(path: string, body: unknown): Promise<{ ok: boolean; status: number; data: T }> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    // Track-order demo gate (2026-12-02): the stored preview token rides
    // as X-Preview-Token — the same token the shop listing/checkout use —
    // so a demo order resolves only in Jaber's demo browser. Without a
    // token the header is absent and the server answers 404 for demos,
    // exactly like a non-existent order. Real orders are unaffected.
    // (The header is already on the server's CORS allow-list.)
    const previewToken = getPreviewToken();
    const res = await fetch(`${RENDER_ORIGIN}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(previewToken ? { 'X-Preview-Token': previewToken } : {}),
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = (await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, status: res.status, data };
  } finally {
    window.clearTimeout(timer);
  }
}

/** Verify order code + registered phone, return the tracked order. */
export async function trackOrderByPhone(
  orderCode: string,
  customerPhone: string,
): Promise<TrackResult> {
  let res: { ok: boolean; status: number; data: { order?: CustomerTrackedOrder; actionToken?: string; code?: string } };
  try {
    res = await postJson('/api/orders/track', { orderCode, customerPhone });
  } catch {
    throw new Error('network');
  }
  if (!res.ok || !res.data.order) {
    if (res.status === 429 || res.data.code === 'RATE_LIMITED') throw new Error('rate-limited');
    if (res.status === 404 || res.data.code === 'ORDER_NOT_MATCHED') throw new Error('not-found');
    if (res.status === 400 || res.data.code === 'VALIDATION_ERROR') throw new Error('validation');
    // Anything else — 5xx, an unparseable body, a 200 with no order —
    // is a server/network problem, NEVER 'not-found': a Render error
    // must not tell the customer their order doesn't exist.
    throw new Error('network');
  }
  return { order: res.data.order, actionToken: String(res.data.actionToken || '') };
}

export type CancelErrorKind = 'rate-limited' | 'session-expired' | 'shipped' | 'delivered' | 'cancelled' | 'reason-required' | 'network';

/** Cancel a verified order. Returns the updated order on success. */
export async function cancelTrackedOrder(
  orderCode: string,
  customerPhone: string,
  actionToken: string,
  reason: string,
): Promise<CustomerTrackedOrder> {
  let res: { ok: boolean; status: number; data: { order?: CustomerTrackedOrder; code?: string; error?: string } };
  try {
    res = await postJson('/api/orders/track/cancel', {
      orderCode,
      customerPhone,
      actionToken,
      reason,
    });
  } catch {
    throw new Error('network');
  }
  if (!res.ok || !res.data.order) {
    const code = res.data.code || '';
    if (res.status === 429 || code === 'RATE_LIMITED') throw new Error('rate-limited');
    // 401 (INVALID_TRACKING_TOKEN — bad/expired token), 403
    // (UNAUTHORIZED — the token doesn't match this order/phone) and 404
    // (NOT_FOUND — the order is gone) all mean the 15-minute action
    // token can no longer be used: the customer must verify again.
    // They must NOT fall through to 'network'.
    if (
      res.status === 401 ||
      res.status === 403 ||
      res.status === 404 ||
      code === 'INVALID_TRACKING_TOKEN' ||
      code === 'UNAUTHORIZED' ||
      code === 'NOT_FOUND'
    )
      throw new Error('session-expired');
    if (code === 'ORDER_ALREADY_SHIPPED') throw new Error('shipped');
    if (code === 'ORDER_ALREADY_DELIVERED') throw new Error('delivered');
    if (code === 'ORDER_ALREADY_CANCELLED') throw new Error('cancelled');
    if (code === 'REASON_REQUIRED') throw new Error('reason-required');
    throw new Error('network');
  }
  return res.data.order;
}

export function formatTrackDate(rawIso: string, lang: 'bn' | 'en', withTime = true): string {
  // The server stores space-separated UTC timestamps
  // ("2026-11-29 10:31:00") — normalise to real ISO first ('T' + 'Z':
  // appending 'Z' to the space form relies on lax browser parsing),
  // and render explicitly in Asia/Dhaka, never the viewer's locale.
  const iso = rawIso.trim().replace(' ', 'T');
  const normalized = /Z$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return rawIso;
  return d.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    timeZone: 'Asia/Dhaka',
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: 'short' } : {}),
  });
}

/** The server stores districts as "Inside Dhaka" / "Outside Dhaka (…)" —
 * render the Bengali form when the page is Bengali. */
export function translateDistrictLabel(rawDistrict: string, lang: 'bn' | 'en'): string {
  if (lang === 'en') return rawDistrict;
  if (rawDistrict === 'Inside Dhaka') return 'ঢাকার ভেতরে';
  if (rawDistrict.startsWith('Outside Dhaka (')) {
    const inner = rawDistrict.slice('Outside Dhaka ('.length, -1);
    return `ঢাকার বাইরে (${inner})`;
  }
  if (rawDistrict === 'Outside Dhaka') return 'ঢাকার বাইরে';
  return rawDistrict;
}
