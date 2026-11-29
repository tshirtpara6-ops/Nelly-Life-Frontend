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
// get a 20s timeout and surface a plain network error on abort.

import { RENDER_ORIGIN } from '../siteSettings';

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

const FETCH_TIMEOUT_MS = 20000;

async function postJson<T>(path: string, body: unknown): Promise<{ ok: boolean; status: number; data: T }> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${RENDER_ORIGIN}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    if (res.data.code === 'VALIDATION_ERROR') throw new Error('validation');
    throw new Error('not-found');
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
    if (res.status === 401 || code === 'INVALID_TRACKING_TOKEN') throw new Error('session-expired');
    if (code === 'ORDER_ALREADY_SHIPPED') throw new Error('shipped');
    if (code === 'ORDER_ALREADY_DELIVERED') throw new Error('delivered');
    if (code === 'ORDER_ALREADY_CANCELLED') throw new Error('cancelled');
    if (code === 'REASON_REQUIRED') throw new Error('reason-required');
    throw new Error('network');
  }
  return res.data.order;
}

export function formatTrackDate(rawIso: string, lang: 'bn' | 'en', withTime = true): string {
  const normalized = rawIso.endsWith('Z') || rawIso.includes('T') ? rawIso : `${rawIso}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return rawIso;
  return d.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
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
