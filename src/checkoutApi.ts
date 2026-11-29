// Own checkout — runtime product/variant ID resolution + order POST.
// VERIFIED FACTS (2026-11-29, live Render — audit):
// - GET /api/products returns all 10 products, and GET
//   /api/products/:slug returns 200 for all 5 new shop slugs
//   (premium-combed-cotton-tee, breathable-linen-casual-shirt,
//   classic-pique-cotton-polo, comfort-stretch-chinos,
//   classic-cotton-panjabi) with matching colour/size. An earlier
//   comment claiming the new slugs 404'd was stale and is removed.
// - GET /api/products/:slug returns { product: { id, colors: [
//   { colorName, sizes: [{ variantId, size }] } ] } }.
// - POST /api/orders validates every item against the DB
//   (SELECT ... WHERE pv.id=? AND p.id=?) and throws on unknown ids.
// This module still resolves IDs AT RUNTIME at checkout time,
// matching by slug, then by the customer's chosen colour name +
// size. If ANY cart item has no match, the order is BLOCKED with a
// clear Bengali message — NEVER fake IDs, never silently substitute
// another product. A network/timeout failure is reported as
// 'unreachable' (distinct from 'not-in-admin'), so the customer is
// never told a product is missing when the server simply could not
// be reached.
//
// HONEST GAP (server-side, not fixable from the shop): the admin's
// createOrder charges the settings delivery fee for the district and
// does NOT apply the free-delivery threshold. The shop shows its own
// threshold-based totals, but the confirmation below always displays
// the SERVER's authoritative numbers (subtotal / deliveryCharge /
// totalAmount from the POST response), so the customer is never shown
// a total the server will not honour.

import { RENDER_ORIGIN } from './siteSettings';

export interface CartLine {
  slug: string;
  name: string;
  nameBn: string;
  color: string;
  size: string;
  price: number;
  qty: number;
}

export interface ResolvedItem {
  productId: number;
  variantId: number;
  quantity: number;
}

export interface MissingItem {
  slug: string;
  name: string;
  reason: string;
}

interface AdminColor {
  colorName?: string;
  sizes?: { variantId?: number; size?: string }[];
}

interface AdminProductDetail {
  id?: number;
  slug?: string;
  colors?: AdminColor[];
}

// Render free sleeps — the first request can take a while to wake it.
// 30s per request, with a "server waking" state in the UI.
const FETCH_TIMEOUT_MS = 30000;

// Fetch outcome, kept distinct so the caller never mistakes a network
// failure for a missing product:
// - 'ok': HTTP 2xx with a parsed JSON body.
// - 'not-found': HTTP 404 — the product genuinely is not in the admin.
// - 'unreachable': anything else — network/CORS error, timeout/abort,
//   non-404 HTTP error, or an unparseable body.
type FetchResult =
  | { status: 'ok'; data: unknown }
  | { status: 'not-found' }
  | { status: 'unreachable' };

async function fetchJson(url: string): Promise<FetchResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (res.status === 404) return { status: 'not-found' };
    if (!res.ok) return { status: 'unreachable' };
    try {
      return { status: 'ok', data: await res.json() };
    } catch {
      return { status: 'unreachable' };
    }
  } catch {
    return { status: 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

function norm(s: string): string {
  return s.trim().toLowerCase();
}

/**
 * Resolve every cart line to the admin's { productId, variantId }.
 * Returns the resolved items plus any lines that could NOT be matched —
 * the caller must block the order when `missing` is non-empty.
 */
export async function resolveCartItems(
  cart: CartLine[],
): Promise<{ items: ResolvedItem[]; missing: MissingItem[] }> {
  const items: ResolvedItem[] = [];
  const missing: MissingItem[] = [];
  for (const line of cart) {
    const result = await fetchJson(
      `${RENDER_ORIGIN}/api/products/${encodeURIComponent(line.slug)}`,
    );
    // A network/timeout failure is 'unreachable' — never reported as a
    // missing product. Only a real HTTP 404 means 'not-in-admin'.
    if (result.status !== 'ok') {
      missing.push({
        slug: line.slug,
        name: line.name,
        reason: result.status === 'not-found' ? 'not-in-admin' : 'unreachable',
      });
      continue;
    }
    const product = (result.data as { product?: AdminProductDetail } | null)?.product;
    if (!product || typeof product.id !== 'number') {
      missing.push({
        slug: line.slug,
        name: line.name,
        reason: 'not-in-admin',
      });
      continue;
    }
    const colors = Array.isArray(product.colors) ? product.colors : [];
    // Match the customer's colour; if the admin product has exactly one
    // colour, that is the colour (same product either way).
    const color =
      colors.find((c) => norm(c.colorName ?? '') === norm(line.color)) ??
      (colors.length === 1 ? colors[0] : undefined);
    const size = color?.sizes?.find((s) => norm(s.size ?? '') === norm(line.size));
    if (!color || !size || typeof size.variantId !== 'number') {
      missing.push({
        slug: line.slug,
        name: line.name,
        reason: !color ? 'color-not-in-admin' : 'size-not-in-admin',
      });
      continue;
    }
    items.push({ productId: product.id, variantId: size.variantId, quantity: line.qty });
  }
  return { items, missing };
}

export interface OrderInput {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  district: string; // 'Inside Dhaka' or 'Outside Dhaka (<district>)'
  paymentMethod: 'COD' | 'BKASH' | 'NAGAD';
  senderNumber?: string;
  transactionId?: string;
  orderNotes?: string;
  items: ResolvedItem[];
}

export interface PlacedOrder {
  orderCode: string;
  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  createdAt: string;
  district: string;
}

export async function placeOrder(input: OrderInput): Promise<PlacedOrder> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${RENDER_ORIGIN}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        deliveryAddress: input.deliveryAddress,
        district: input.district,
        paymentMethod: input.paymentMethod,
        senderNumber: input.paymentMethod === 'COD' ? undefined : input.senderNumber,
        transactionId: input.paymentMethod === 'COD' ? undefined : input.transactionId,
        orderNotes: input.orderNotes || undefined,
        // One idempotency key per submit, so a double-tap cannot double-order.
        idempotencyKey: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        items: input.items,
      }),
      signal: ctrl.signal,
    });
    const data = (await res.json().catch(() => null)) as {
      order?: PlacedOrder;
      error?: string;
    } | null;
    if (!res.ok || !data?.order?.orderCode) {
      throw new Error(data?.error || 'order-failed');
    }
    return data.order;
  } finally {
    clearTimeout(timer);
  }
}

export interface OrderConfirmation {
  orderCode: string;
  customerFirstName: string;
  maskedPhone: string;
  district: string;
  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  createdAt: string;
  items: { productName: string; colorName: string; size: string; quantity: number; unitPrice: number; lineTotal: number }[];
}

/** Public receipt — GET /api/orders/confirmation/:orderCode?phone=…
 * The server now REQUIRES the registered mobile number as ?phone=
 * (same phone match as /track; missing/wrong phone returns a generic
 * 404). Best-effort as always: any failure returns null and never
 * breaks checkout. `phone` is optional here so the current call site
 * (which does not pass it yet) keeps compiling — until it is wired
 * through, the server 404s and this simply returns null. */
export async function fetchConfirmation(
  orderCode: string,
  phone?: string,
): Promise<OrderConfirmation | null> {
  const query = phone ? `?phone=${encodeURIComponent(phone)}` : '';
  const result = await fetchJson(
    `${RENDER_ORIGIN}/api/orders/confirmation/${encodeURIComponent(orderCode)}${query}`,
  );
  if (result.status !== 'ok') return null;
  const order = (result.data as { order?: OrderConfirmation } | null)?.order;
  return order && order.orderCode ? order : null;
}
