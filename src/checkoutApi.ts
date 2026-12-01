// Own checkout — runtime product/variant ID resolution + order POST.
// VERIFIED FACTS (2026-11-29, live Render — audit):
// - GET /api/products returns all 10 products, and GET
//   /api/products/:slug returns 200 for all 5 new shop slugs
//   (premium-combed-cotton-tee, breathable-linen-casual-shirt,
//   classic-pique-cotton-polo, comfort-stretch-chinos,
//   classic-cotton-panjabi) with matching colour/size. An earlier
//   comment claiming the new slugs 404'd was stale and is removed.
// - GET /api/products/:slug returns { product: { id, price, salePrice,
//   colors: [ { colorName, sizes: [{ variantId, size, stock }] } ] } }.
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
// createOrder applies the free-delivery threshold from Settings — free
// when freeDeliveryMin > 0 AND subtotal >= min (0 = off, db.ts:2813).
// The shop mirrors that rule in deliveryFeeFor, and the confirmation
// below always displays the SERVER's authoritative numbers (subtotal /
// deliveryCharge / totalAmount from the POST response), so the customer
// is never shown a total the server will not honour.

import { RENDER_ORIGIN, getPreviewToken } from './siteSettings';

export interface CartLine {
  slug: string;
  name: string;
  nameBn: string;
  color: string;
  size: string;
  price: number;
  qty: number;
  /** True when the line is a demo product (set at add time, lib/cart.ts).
      resolveCartItems refuses demo lines while Developer Mode is OFF. */
  demo?: boolean;
}

export interface ResolvedItem {
  productId: number;
  variantId: number;
  quantity: number;
}

export interface MissingItem {
  slug: string;
  name: string;
  // 'not-in-admin' | 'unreachable' | 'color-not-in-admin' |
  // 'size-not-in-admin' | 'out-of-stock' | 'insufficient-stock' |
  // 'demo' — a demo product blocked because Developer Mode is OFF.
  // NOTE (Batch C): App.tsx renders every reason with the same generic
  // copy today — map 'out-of-stock' / 'insufficient-stock' to their own
  // Bengali text there ("স্টকে নেই — সরিয়ে নিন বা অন্য সাইজ বেছে নিন").
  // CheckoutView renders 'demo' in its "gone" group (the existing
  // productNotInAdmin block) — no new string is invented for it.
  reason: string;
}

// A line whose admin price moved after the customer added it to the
// cart. The order is NOT blocked — the caller (Batch C) warns the
// customer and the confirmation shows the server's numbers.
export interface PriceWarning {
  slug: string;
  name: string;
  cartPrice: number;
  adminPrice: number;
}

interface AdminSize {
  variantId?: number;
  size?: string;
  // Stock the API already returns per variant (GET /api/products/:slug
  // → colors[].sizes[]: { variantId, size, stock }).
  stock?: number;
}

interface AdminColor {
  colorName?: string;
  sizes?: AdminSize[];
}

interface AdminProductDetail {
  id?: number;
  slug?: string;
  // Regular price and the effective sale price (null = no sale). The API
  // returns salePrice already resolved (null unless 0 <= sale < price).
  price?: number;
  salePrice?: number | null;
  colors?: AdminColor[];
}

// Where the checkout phone is stashed after a successful order, so the
// Track Order page can prefill it. sessionStorage only — never the URL.
export const CHECKOUT_PHONE_STORAGE_KEY = 'neyli-checkout-phone';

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
 * the caller must block the order when `missing` is non-empty — plus
 * `priceWarnings` for lines whose admin price moved after the customer
 * added them to the cart (warn only, never block: the confirmation
 * shows the server's authoritative numbers).
 *
 * DEMO GATE (Developer Mode, Jaber 2026-11-30): when developerMode is
 * NOT true (live mode), any line flagged demo is refused HERE, before
 * any network call, with reason 'demo' — a stale cart kept from a
 * dev-ON visit (or a tampered cart) can never order a demo in live
 * mode. CheckoutView renders 'demo' in its existing "gone" group.
 * When developerMode IS true, demos order exactly like real products.
 * `developerMode` defaults to false (block demos) when not passed.
 *
 * One GET per DISTINCT slug, in parallel — duplicate lines for the same
 * product share one request instead of one 30s fetch per cart line.
 */
export async function resolveCartItems(
  cart: CartLine[],
  developerMode?: boolean,
): Promise<{ items: ResolvedItem[]; missing: MissingItem[]; priceWarnings: PriceWarning[] }> {
  const items: ResolvedItem[] = [];
  const missing: MissingItem[] = [];
  const priceWarnings: PriceWarning[] = [];
  // Demo lines are refused before any fetch (see the demo gate above).
  const demoBlocked = new Set<string>();
  if (developerMode !== true) {
    for (const line of cart) {
      if (line.demo === true && !demoBlocked.has(line.slug)) {
        demoBlocked.add(line.slug);
        missing.push({ slug: line.slug, name: line.name, reason: 'demo' });
      }
    }
  }
  const slugs = [...new Set(cart.map((line) => line.slug))].filter((s) => !demoBlocked.has(s));
  const fetched = await Promise.all(
    slugs.map((slug) =>
      fetchJson(`${RENDER_ORIGIN}/api/products/${encodeURIComponent(slug)}`),
    ),
  );
  const bySlug = new Map(slugs.map((slug, i) => [slug, fetched[i] as FetchResult]));
  for (const line of cart) {
    if (demoBlocked.has(line.slug)) continue;
    const result = bySlug.get(line.slug);
    // A network/timeout failure is 'unreachable' — never reported as a
    // missing product. Only a real HTTP 404 means 'not-in-admin'.
    if (!result || result.status !== 'ok') {
      missing.push({
        slug: line.slug,
        name: line.name,
        reason: result?.status === 'not-found' ? 'not-in-admin' : 'unreachable',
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
    // Match the customer's colour exactly (case-insensitive). The
    // single-colour fallback applies ONLY when the cart has no colour
    // at all — a stale/tampered colour must never silently resolve to
    // the admin's colour while the summary shows the customer's.
    const color =
      colors.find((c) => norm(c.colorName ?? '') === norm(line.color)) ??
      (line.color.trim() === '' && colors.length === 1 ? colors[0] : undefined);
    const size = color?.sizes?.find((s) => norm(s.size ?? '') === norm(line.size));
    if (!color || !size || typeof size.variantId !== 'number') {
      missing.push({
        slug: line.slug,
        name: line.name,
        reason: !color ? 'color-not-in-admin' : 'size-not-in-admin',
      });
      continue;
    }
    // Stock the API already returns — block here instead of failing at
    // Place Order: 0 stock, or fewer in stock than the customer wants.
    const stock = typeof size.stock === 'number' ? size.stock : undefined;
    if (stock !== undefined && stock <= 0) {
      missing.push({ slug: line.slug, name: line.name, reason: 'out-of-stock' });
      continue;
    }
    if (stock !== undefined && line.qty > stock) {
      missing.push({ slug: line.slug, name: line.name, reason: 'insufficient-stock' });
      continue;
    }
    // Price drift: the admin's effective price is the sale price when
    // one is set (0 <= sale < regular, same rule as the server), else
    // the regular price. Warn when it differs from the cart snapshot.
    const regular = typeof product.price === 'number' ? product.price : undefined;
    const sale = typeof product.salePrice === 'number' ? product.salePrice : undefined;
    const adminPrice =
      sale !== undefined && regular !== undefined && sale >= 0 && sale < regular
        ? sale
        : regular;
    if (adminPrice !== undefined && adminPrice !== line.price) {
      priceWarnings.push({
        slug: line.slug,
        name: line.name,
        cartPrice: line.price,
        adminPrice,
      });
    }
    items.push({ productId: product.id, variantId: size.variantId, quantity: line.qty });
  }
  return { items, missing, priceWarnings };
}

export interface OrderInput {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  district: string; // 'Inside Dhaka' or 'Outside Dhaka (<district>)'
  /** Delivery zone from the shop's Inside/Outside toggle (P1-2): the
      server honours this when present instead of re-pricing from the
      district string, so the charged total matches the shown total. */
  deliveryZone: 'inside' | 'outside';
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

// Idempotency (H-P1-1, re-fixed 2026-11-30): ONE key per distinct
// order, reused across retries AND across a full resubmit of the
// identical order. The fingerprint is built from the resolved items
// (productId/variantId/qty — the canonical form of the cart's
// slug+colour+size+qty, mapped 1:1 by resolveCartItems) plus the
// customer name, phone, delivery address, district, delivery zone,
// order notes, payment method and, for bKash/Nagad, the transaction
// id / sender number. A retry after a timeout abort therefore re-sends
// the SAME key and the server returns the existing order instead of
// creating a second one.
//
// ROOT CAUSE of the live-test duplicate (NL-100388, 2026-11-29): the
// old code kept the key only in module memory and CLEARED it on
// success, so a full resubmit after a successful order (cart cleared
// by App.tsx, same items re-added) generated a FRESH key and the
// server's UNIQUE(idempotency_key) check never saw a match. The key
// is therefore now persisted in sessionStorage together with the
// fingerprint and the placed-at time, and is NOT cleared on success.
// Reuse is time-boxed to 10 minutes — the same window as the
// server-side duplicate guard in db.ts createOrder, which is the
// authoritative defence (the shop is stateless across reloads). After
// 10 minutes the same fingerprint gets a fresh key, so a genuine
// repeat purchase later is never swallowed; a changed fingerprint
// (different cart/customer/address/payment) always gets a fresh key.
// On failure the key is KEPT (placedAt stays null), so the next retry
// — even after a reload — reuses it.
const IDEMPOTENCY_REUSE_WINDOW_MS = 10 * 60 * 1000;
const LAST_ORDER_STORAGE_KEY = 'neyli-last-placed-order';

interface PersistedOrderKey {
  fingerprint: string;
  key: string;
  placedAt: number | null;
}

let lastOrderFingerprint: string | null = null;
let lastIdempotencyKey: string | null = null;
let lastOrderPlacedAt: number | null = null;

function readPersistedOrderKey(): PersistedOrderKey | null {
  try {
    const raw = sessionStorage.getItem(LAST_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedOrderKey>;
    if (typeof parsed.fingerprint !== 'string' || typeof parsed.key !== 'string') return null;
    return {
      fingerprint: parsed.fingerprint,
      key: parsed.key,
      placedAt: typeof parsed.placedAt === 'number' ? parsed.placedAt : null,
    };
  } catch {
    return null;
  }
}

function persistOrderKey(entry: PersistedOrderKey): void {
  lastOrderFingerprint = entry.fingerprint;
  lastIdempotencyKey = entry.key;
  lastOrderPlacedAt = entry.placedAt;
  try {
    sessionStorage.setItem(LAST_ORDER_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // storage unavailable — the in-memory key still covers this session
  }
}

function idempotencyKeyFor(fingerprint: string): string {
  const now = Date.now();
  const freshWithinWindow = (placedAt: number | null) =>
    placedAt === null || now - placedAt <= IDEMPOTENCY_REUSE_WINDOW_MS;
  if (
    fingerprint === lastOrderFingerprint &&
    lastIdempotencyKey &&
    freshWithinWindow(lastOrderPlacedAt)
  ) {
    return lastIdempotencyKey;
  }
  const persisted = readPersistedOrderKey();
  if (
    persisted &&
    persisted.fingerprint === fingerprint &&
    freshWithinWindow(persisted.placedAt)
  ) {
    lastOrderFingerprint = persisted.fingerprint;
    lastIdempotencyKey = persisted.key;
    lastOrderPlacedAt = persisted.placedAt;
    return persisted.key;
  }
  const key = `shop-${now}-${Math.random().toString(36).slice(2, 10)}`;
  // Persist immediately (placedAt null = not yet placed): a timeout /
  // reload before the order lands still retries with the same key.
  persistOrderKey({ fingerprint, key, placedAt: null });
  return key;
}

function recordPlacedOrder(fingerprint: string, key: string): void {
  persistOrderKey({ fingerprint, key, placedAt: Date.now() });
}

/**
 * Map a server error string to a user-safe Bengali message. Only the
 * exact strings the order route actually returns are mapped (route
 * validation in server.ts + createOrder errors in db.ts) — note there
 * is NO "payment method not available" string on the server; the real
 * one is 'Invalid payment method selected.'. Anything unknown throws
 * the generic code 'order-failed' (App.tsx renders its generic message
 * for that code) — never show a raw English server string verbatim.
 * NOTE (Batch C): the App.tsx-side mapping to t.* keys belongs there.
 */
function mapOrderError(raw: string | undefined): string {
  const msg = (raw ?? '').trim();
  if (!msg) return 'order-failed';
  if (msg === 'This size is currently out of stock.')
    return 'এই সাইজটি এখন স্টকে নেই। কার্ট থেকে সরিয়ে অন্য সাইজ বেছে নিন।';
  if (msg.startsWith('Only ') && msg.includes('unit(s) available'))
    return 'এই সাইজের যথেষ্ট স্টক নেই। পরিমাণ কমিয়ে আবার চেষ্টা করুন।';
  if (msg.startsWith('Maximum available stock'))
    return 'এই সাইজের স্টক ইতিমধ্যেই আপনার ব্যাগে আছে — আর যোগ করা যাচ্ছে না।';
  if (msg === 'Selected product variant is unavailable.')
    return 'এই পণ্যের ভ্যারিয়েন্টটি এখন আর পাওয়া যাচ্ছে না। কার্ট থেকে সরিয়ে আবার চেষ্টা করুন।';
  if (msg === 'Selected color and size combination is invalid.')
    return 'রং ও সাইজের এই সমন্বয়টি সঠিক নয়। কার্ট থেকে সরিয়ে আবার বেছে নিন।';
  if (msg === 'Please enter a valid customer name.') return 'সঠিক নাম দিন।';
  if (msg === 'Please enter a valid mobile number.') return 'সঠিক মোবাইল নম্বর দিন।';
  if (msg === 'Please enter a complete delivery address.') return 'সম্পূর্ণ ঠিকানা দিন।';
  if (msg === 'Please select your delivery district / area.') return 'জেলা / এলাকা দিন।';
  if (msg === 'Invalid payment method selected.')
    return 'পেমেন্ট মাধ্যমটি সঠিক নয়। আবার বেছে নিন।';
  if (msg === 'Your cart is empty.') return 'কার্ট খালি — আগে কিছু যোগ করুন।';
  return 'order-failed';
}

export async function placeOrder(input: OrderInput): Promise<PlacedOrder> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  // Preview token (Rule 10): when present, the order POST carries it so
  // the server can flag the order as a test order (and reject demo
  // items posted without one). The fingerprint also records whether
  // this is a preview order, so a test order's idempotency key can
  // never swallow a later identical REAL order (or vice versa).
  const previewToken = getPreviewToken();
  // Same fingerprint → same key, so a retry after a timeout re-sends
  // the key the server may already have honoured.
  const fingerprint = JSON.stringify({
    customerName: input.customerName,
    phone: input.customerPhone,
    address: input.deliveryAddress,
    district: input.district,
    deliveryZone: input.deliveryZone,
    orderNotes: input.orderNotes?.trim() || undefined,
    paymentMethod: input.paymentMethod,
    preview: previewToken ? true : false,
    senderNumber: input.paymentMethod === 'COD' ? undefined : input.senderNumber?.trim(),
    transactionId: input.paymentMethod === 'COD' ? undefined : input.transactionId?.trim().toLowerCase(),
    items: input.items,
  });
  const idempotencyKey = idempotencyKeyFor(fingerprint);
  let res: Response;
  try {
    res = await fetch(`${RENDER_ORIGIN}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        deliveryAddress: input.deliveryAddress,
        district: input.district,
        deliveryZone: input.deliveryZone,
        paymentMethod: input.paymentMethod,
        senderNumber: input.paymentMethod === 'COD' ? undefined : input.senderNumber,
        transactionId: input.paymentMethod === 'COD' ? undefined : input.transactionId,
        orderNotes: input.orderNotes || undefined,
        idempotencyKey,
        items: input.items,
        ...(previewToken ? { previewToken } : {}),
      }),
      signal: ctrl.signal,
    });
  } catch {
    // Network failure / timeout abort: the order may or may not have
    // been created — keep the key (never clear it here) so the retry
    // reuses it, and report the generic failure, never a raw English
    // fetch error verbatim.
    throw new Error('order-failed');
  } finally {
    clearTimeout(timer);
  }
  const data = (await res.json().catch(() => null)) as {
    order?: PlacedOrder;
    error?: string;
  } | null;
  if (!res.ok || !data?.order?.orderCode) {
    // Mapped Bengali message, or 'order-failed' for anything unknown.
    // The key stays set on this failure path so a retry reuses it.
    throw new Error(mapOrderError(data?.error));
  }
  // Do NOT clear the key on success (old bug): record the placed order
  // so an identical full resubmit within 10 minutes reuses this key
  // and the server returns this same order instead of a second one.
  recordPlacedOrder(fingerprint, idempotencyKey);
  // Stash the checkout phone (session only, never in the URL) so the
  // Track Order page can prefill it after the route change.
  try {
    sessionStorage.setItem(CHECKOUT_PHONE_STORAGE_KEY, input.customerPhone);
  } catch {
    // storage unavailable — the track form just stays empty
  }
  return data.order;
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
