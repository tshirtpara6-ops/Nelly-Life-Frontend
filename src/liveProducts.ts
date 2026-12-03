// Live product catalogue — admin products reach the shop WITHOUT a rebuild.
//
// ROOT CAUSE (P2, live test 2026-11-29): the shop rendered only the
// STATIC list baked in at build time (src/data/products.ts PRODUCTS).
// checkoutApi.ts only ever fetched GET /api/products/:slug at checkout
// time to resolve prices/stock — the shop NEVER fetched the live product
// LIST, so a product created in admin ("টেস্ট কটন টি-শার্ট" ৳500) stayed
// invisible in the shop for 15+ minutes. This module fixes that.
//
// DESIGN (fallback-first, same pattern as siteSettings.ts):
// - The shop renders INSTANTLY from the built-in list. This fetch runs
//   in the background on mount and only ADDS to what is shown.
// - GET /api/products (published only) gives the list; for every slug
//   NOT in the built-in list, GET /api/products/:slug is fetched in
//   parallel for the full detail (colours, sizes, gallery, fabric) the
//   list endpoint does not carry. Slugs already built-in are NOT
//   re-fetched in full — the list card is enough to sync their price /
//   sale / featured / isNew flags (admin is the price truth; the
//   checkout already treats it that way and warns on drift).
// - CORS: Render DOES send Access-Control-Allow-Origin for the Vercel
//   origin (verified live 2026-11-29 on GET /api/products), so the
//   browser CAN read this endpoint. The old "Render sends no CORS
//   headers" comments in scripts/fetch-seo.mjs and src/lib/seo.ts are
//   stale — the CORS middleware in the admin server allows the two
//   public origins. Only the SEO records stay build-time baked.
// - Render free SLEEPS: the list fetch gets a 60s timeout (a cold wake
//   takes far longer than the 2.5s settings timeout) and the wake-up
//   taps from useSiteSettings() are already warming it in parallel.
//   ANY failure (timeout, offline, non-200, bad shape) returns null
//   and the shop keeps showing exactly what it showed before — the
//   shop NEVER depends on Render being awake.
// - The last good catalogue is cached in localStorage, so a returning
//   visitor sees admin-added products instantly even while Render
//   sleeps; the background fetch then refreshes it.
// - No new dependencies. No WhatsApp anywhere. Demo products are
//   untouched (merge lives in src/data/products.ts; a live product is
//   real unless the admin flags it isDemo, and then it is demo in
//   every mode — see adminDetailToProduct / priceSyncFrom).
//
// VALIDITY GATES (a live product is shown only if it can actually be
// bought — otherwise it is silently skipped, never rendered broken):
// - non-empty slug / name / category, finite price > 0;
// - at least one colour with a usable image AND at least one size
//   (checkout resolves a variantId per colour+size; a product with no
//   variants cannot be ordered, and ProductDetail reads sizes[0]);
// - at least one usable image. Admin images are Cloudinary https URLs
//   (usable) or Render /uploads/... paths (resolved against the Render
//   origin, usable). /src/assets/... paths are NOT servable on Vercel
//   and are dropped — a product whose ONLY images are those cannot
//   display here (the 5 seeded products carry those paths, but they
//   are built-in anyway, so this only bites a hypothetical admin
//   product that reuses a local seed path).
// - Bengali fields: the admin API carries NO Bengali text, so nameBn /
//   categoryBn / fabricBn / detailBn fall back to the English values.
//   Nothing is translated or invented.
// - Admin ids collide with the built-in ids (both are 1-5 live), so
//   live-only products get id = 100000 + admin id (built-ins are 1-5,
//   demos are 101-118); ids are only used as React keys and for the
//   "not this product" related-products filter.

import { useEffect, useState } from 'react';
import { RENDER_ORIGIN } from './siteSettings';
import { PRODUCTS, type Audience, type Product, type ProductColor } from './data/products';

export const LIVE_PRODUCTS_URL = `${RENDER_ORIGIN}/api/products`;
const CACHE_KEY = 'neyli-live-products';
// Render free cold-wakes slowly; the settings fetch gives up after
// 2.5s, but this fetch is background-only, so it can afford to wait.
const LIST_TIMEOUT_MS = 60000;
const DETAIL_TIMEOUT_MS = 30000;
const LIVE_ID_OFFSET = 100000;

/** Price/flag sync for a slug that is ALSO in the built-in list.
    isDemo carries the admin's demo flag for that slug when the admin
    sends one (boolean); absent = the admin says nothing and the
    built-in flag stands. */
export interface AdminPriceSync {
  /** Effective display price (sale price when one is set, else regular). */
  price: number;
  /** Regular price, only when on sale (drives the strikethrough + -% pill). */
  compareAt?: number;
  featured: boolean;
  isNew: boolean;
  isDemo?: boolean;
  /** Per-product free delivery (Jaber, 2026-12-02) — present only when
      the admin flags this slug true. */
  freeDelivery?: boolean;
}

export interface LiveCatalogue {
  /** Full products for admin slugs NOT in the built-in list. */
  fresh: Product[];
  /** Price/flag sync keyed by lower-cased slug, for built-in slugs. */
  priceSync: Record<string, AdminPriceSync>;
  /** True once the catalogue is settled for this visit (P2-5): either
      a usable cache was read instantly, or the background fetch has
      finished (or given up after the wait cap). While false, a product
      page must show a loading state, not "not found" — an admin product
      may simply not have arrived yet. */
  loaded?: boolean;
}

const EMPTY_CATALOGUE: LiveCatalogue = { fresh: [], priceSync: {} };

// --- Admin API shapes (verified live 2026-11-29 + server/db.ts) --------

interface AdminListCard {
  id?: unknown;
  slug?: unknown;
  name?: unknown;
  category?: unknown;
  audience?: unknown;
  price?: unknown;
  salePrice?: unknown;
  primaryImage?: unknown;
  featured?: unknown;
  isNew?: unknown;
  isDemo?: unknown;
  /** Per-product free delivery flag from the admin (Jaber, 2026-12-02). */
  freeDelivery?: unknown;
}

interface AdminDetailColor {
  colorName?: unknown;
  thumbnailUrl?: unknown;
  images?: unknown;
  sizes?: Array<{ size?: unknown; stock?: unknown }>;
}

interface AdminDetail {
  id?: unknown;
  slug?: unknown;
  name?: unknown;
  category?: unknown;
  audience?: unknown;
  price?: unknown;
  salePrice?: unknown;
  fabricComposition?: unknown;
  shortDetails?: unknown;
  tags?: unknown;
  featured?: unknown;
  isNew?: unknown;
  isDemo?: unknown;
  /** Per-product free delivery flag from the admin (Jaber, 2026-12-02). */
  freeDelivery?: unknown;
  colors?: AdminDetailColor[];
  galleryImages?: unknown;
}

// --- Small validators ----------------------------------------------------

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isValidSlug(v: unknown): v is string {
  return isNonEmptyString(v) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.trim());
}

function money(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : undefined;
}

/** Effective sale price: only when 0 <= sale < regular (same rule as
    the server's parseSalePrice and checkoutApi's price drift check). */
function effectiveSale(price: number, rawSale: unknown): number | null {
  if (typeof rawSale !== 'number' || !Number.isFinite(rawSale)) return null;
  const sale = Math.round(rawSale);
  return sale >= 0 && sale < price ? sale : null;
}

function isAudience(v: unknown): v is Audience {
  return (
    v === 'men' ||
    v === 'women' ||
    v === 'teens' ||
    v === 'teens-boys' ||
    v === 'teens-girls' ||
    v === 'kids' ||
    v === 'kids-boys' ||
    v === 'kids-girls'
  );
}

function groupFor(category: string): string {
  const known: Record<string, string> = {
    'Essential Tee': 'topwear',
    'Casual Shirts': 'topwear',
    Knitwear: 'topwear',
    Trousers: 'bottomwear',
    Panjabi: 'traditional',
  };
  if (known[category]) return known[category];
  const c = category.toLowerCase();
  if (/panjabi|kurta|shalwar|kameez|fatua|traditional|punjabi/.test(c)) return 'traditional';
  if (/trouser|pant|chino|jean|short|skirt|bottom|lungi|pajama/.test(c)) return 'bottomwear';
  return 'topwear';
}

/** Resolve an admin image reference to a URL the Vercel shop can load,
    or undefined when it cannot be displayed here. */
function resolveImageUrl(raw: unknown): string | undefined {
  if (!isNonEmptyString(raw)) return undefined;
  const v = raw.trim();
  if (/^https?:\/\//i.test(v)) return v;
  // Admin-repo local paths are not servable on this origin (see the
  // same rule in src/lib/seo.ts absImageUrl).
  if (v.startsWith('/src/assets/')) return undefined;
  // Render-served uploads (and any other absolute path on the admin).
  if (v.startsWith('/')) return `${RENDER_ORIGIN}${v}`;
  return undefined;
}

function dedupeKeepOrder(urls: (string | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of urls) {
    if (u && !seen.has(u)) {
      seen.add(u);
      out.push(u);
    }
  }
  return out;
}

// --- Conversion -----------------------------------------------------------

function priceSyncFrom(card: AdminListCard): AdminPriceSync | null {
  const price = money(card.price);
  if (price === undefined) return null;
  const sale = effectiveSale(price, card.salePrice);
  return {
    price: sale ?? price,
    ...(sale !== null ? { compareAt: price } : {}),
    featured: card.featured === true,
    isNew: card.isNew === true,
    // isDemo only when the admin actually sends a boolean — absent
    // means "no opinion", and the built-in flag stands (products.ts).
    ...(typeof card.isDemo === 'boolean' ? { isDemo: card.isDemo } : {}),
    // Per-product free delivery (Jaber, 2026-12-02): only an explicit
    // true rides the sync — absent/false leaves the built-in flag off.
    ...(card.freeDelivery === true ? { freeDelivery: true } : {}),
  };
}

/** Convert a full admin detail record into a shop Product, or null when
    it cannot be displayed / bought (see the validity gates above). */
export function adminDetailToProduct(card: AdminListCard, detail: AdminDetail): Product | null {
  if (!isValidSlug(detail.slug ?? card.slug)) return null;
  const slug = (detail.slug as string).trim().toLowerCase();
  if (!isNonEmptyString(detail.name ?? card.name)) return null;
  const name = (detail.name as string).trim();
  if (!isNonEmptyString(detail.category ?? card.category)) return null;
  const category = (detail.category as string).trim();
  const price = money(detail.price ?? card.price);
  if (price === undefined) return null;
  const adminId = typeof (detail.id ?? card.id) === 'number' ? (detail.id as number) : NaN;
  if (!Number.isFinite(adminId)) return null;

  const sale = effectiveSale(price, detail.salePrice ?? card.salePrice);
  const colorsRaw = Array.isArray(detail.colors) ? detail.colors : [];
  const colors: ProductColor[] = [];
  const sizes: string[] = [];
  const galleryPool: string[] = [];
  // Per-combination availability (রূপ, 2026-12-02): the admin sends
  // per-colour sizes WITH stock, but the old conversion threw the stock
  // away and flattened sizes to plain strings — so a dead size could be
  // picked and only fail at checkout. Keep both, exactly as sent.
  const variantSizes: Record<string, string[]> = {};
  const variantStock: Record<string, Record<string, number>> = {};
  for (const c of colorsRaw) {
    if (!isNonEmptyString(c.colorName)) continue;
    const colorName = (c.colorName as string).trim();
    const imgs = dedupeKeepOrder([
      resolveImageUrl(c.thumbnailUrl),
      ...(Array.isArray(c.images) ? c.images.map((i) => resolveImageUrl(i)) : []),
    ]);
    const colorSizes = (Array.isArray(c.sizes) ? c.sizes : [])
      .map((s) => (isNonEmptyString(s.size) ? (s.size as string).trim() : ''))
      .filter(Boolean);
    const uniqueSizes = [...new Set(colorSizes)];
    // A colour with no usable image or no sizes cannot be shown/bought.
    if (imgs.length === 0 || uniqueSizes.length === 0) continue;
    colors.push({ name: colorName, nameBn: colorName, image: imgs[0] });
    for (const s of uniqueSizes) if (!sizes.includes(s)) sizes.push(s);
    galleryPool.push(...imgs);
    variantSizes[colorName] = uniqueSizes;
    // Stock only when the admin sent a real number (>= 0). Anything
    // else means "unknown" — the size stays available, as before.
    const stockMap: Record<string, number> = {};
    let sawStock = false;
    for (const s of Array.isArray(c.sizes) ? c.sizes : []) {
      if (!isNonEmptyString(s.size)) continue;
      const st = (s as { stock?: unknown }).stock;
      if (typeof st === 'number' && Number.isFinite(st) && st >= 0) {
        stockMap[(s.size as string).trim()] = Math.floor(st);
        sawStock = true;
      }
    }
    if (sawStock) variantStock[colorName] = stockMap;
  }
  if (colors.length === 0 || sizes.length === 0) return null;
  const gallery = dedupeKeepOrder([
    ...(Array.isArray(detail.galleryImages)
      ? detail.galleryImages.map((i) => resolveImageUrl(i))
      : []),
    ...galleryPool,
    resolveImageUrl(card.primaryImage),
  ]);
  if (gallery.length === 0) return null;

  const fabric = isNonEmptyString(detail.fabricComposition)
    ? (detail.fabricComposition as string).trim()
    : isNonEmptyString(detail.tags)
      ? (detail.tags as string).trim()
      : '';
  const detailText = isNonEmptyString(detail.shortDetails) ? (detail.shortDetails as string).trim() : '';
  const audience = isAudience(detail.audience ?? card.audience)
    ? ((detail.audience ?? card.audience) as Audience)
    : undefined;

  return {
    id: LIVE_ID_OFFSET + Math.round(adminId),
    slug,
    name,
    // The admin API carries no Bengali text — fall back to English
    // rather than inventing a translation.
    nameBn: name,
    category,
    categoryBn: category,
    price: sale ?? price,
    ...(sale !== null ? { compareAt: price } : {}),
    group: groupFor(category),
    ...(audience ? { audience } : {}),
    ...(detail.featured === true || card.featured === true ? { featured: true } : {}),
    ...(detail.isNew === true || card.isNew === true ? { isNew: true } : {}),
    // Per-product free delivery (Jaber, 2026-12-02): an explicit true
    // from the admin detail or the list card flags the product.
    ...(detail.freeDelivery === true || card.freeDelivery === true ? { freeDelivery: true } : {}),
    // Demo ONLY when the admin flags this product isDemo — a product
    // Jaber adds via admin is always real unless flagged demo here.
    ...(detail.isDemo === true ? { demo: true } : {}),
    fabric,
    fabricBn: fabric,
    detail: detailText,
    detailBn: detailText,
    image: gallery[0],
    gallery,
    colors,
    sizes,
    ...(Object.keys(variantSizes).length > 0 ? { variantSizes } : {}),
    ...(Object.keys(variantStock).length > 0 ? { variantStock } : {}),
  };
}

// --- Fetch ----------------------------------------------------------------

async function fetchJson(url: string, timeoutMs: number): Promise<unknown | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json().catch(() => null)) as unknown;
  } catch {
    return null; // sleeping server / offline / timeout — caller falls back
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch the live catalogue. Returns null on ANY failure (the caller
 * keeps the built-in list / last cached catalogue). Never throws.
 */
export async function fetchLiveProducts(): Promise<LiveCatalogue | null> {
  const listRaw = await fetchJson(LIVE_PRODUCTS_URL, LIST_TIMEOUT_MS);
  const cards = (listRaw as { products?: unknown } | null)?.products;
  if (!Array.isArray(cards)) return null;
  const validCards = cards.filter(
    (c): c is AdminListCard =>
      !!c && typeof c === 'object' && isValidSlug((c as AdminListCard).slug),
  );
  const builtInSlugs = new Set(PRODUCTS.map((p) => p.slug.toLowerCase()));
  const priceSync: Record<string, AdminPriceSync> = {};
  for (const card of validCards) {
    const sync = priceSyncFrom(card);
    if (sync) priceSync[(card.slug as string).trim().toLowerCase()] = sync;
  }
  // Full detail is only needed for slugs the shop does not already
  // carry — the list card already syncs price/flags for built-ins.
  const freshCards = validCards.filter(
    (c) => !builtInSlugs.has((c.slug as string).trim().toLowerCase()),
  );
  const details = await Promise.all(
    freshCards.map((c) =>
      fetchJson(
        `${RENDER_ORIGIN}/api/products/${encodeURIComponent((c.slug as string).trim())}`,
        DETAIL_TIMEOUT_MS,
      ),
    ),
  );
  const fresh: Product[] = [];
  freshCards.forEach((card, i) => {
    const data = details[i] as { product?: AdminDetail } | null;
    const converted = data?.product ? adminDetailToProduct(card, data.product) : null;
    if (converted) fresh.push(converted);
    // A detail fetch that fails (or a product that fails the validity
    // gates) is skipped — it simply does not appear yet; the next
    // visit retries. Never render a half-known product.
  });
  return { fresh, priceSync };
}

// --- Cache ----------------------------------------------------------------

function isValidCachedProduct(p: unknown): p is Product {
  if (!p || typeof p !== 'object') return false;
  const r = p as Record<string, unknown>;
  return (
    isValidSlug(r.slug) &&
    typeof r.price === 'number' &&
    Number.isFinite(r.price) &&
    r.price > 0 &&
    isNonEmptyString(r.image) &&
    Array.isArray(r.colors) &&
    r.colors.length > 0 &&
    Array.isArray(r.sizes) &&
    r.sizes.length > 0 &&
    Array.isArray(r.gallery) &&
    r.gallery.length > 0
  );
}

function readCache(): LiveCatalogue {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return EMPTY_CATALOGUE;
    const data = JSON.parse(raw) as LiveCatalogue | null;
    if (!data || typeof data !== 'object') return EMPTY_CATALOGUE;
    const fresh = Array.isArray(data.fresh) ? data.fresh.filter(isValidCachedProduct) : [];
    const priceSync =
      data.priceSync && typeof data.priceSync === 'object' ? data.priceSync : {};
    const cleanSync: Record<string, AdminPriceSync> = {};
    for (const [slug, s] of Object.entries(priceSync)) {
      if (
        s &&
        typeof s === 'object' &&
        typeof (s as AdminPriceSync).price === 'number' &&
        Number.isFinite((s as AdminPriceSync).price) &&
        (s as AdminPriceSync).price > 0
      ) {
        cleanSync[slug] = s as AdminPriceSync;
      }
    }
    return { fresh, priceSync: cleanSync };
  } catch {
    return EMPTY_CATALOGUE;
  }
}

function writeCache(catalogue: LiveCatalogue): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(catalogue));
  } catch {
    // cache is best-effort only
  }
}

/**
 * Returns the live catalogue: the cached catalogue (or empty) instantly,
 * then the freshly fetched one once the background fetch finishes.
 * The page never waits on the network. On failure the previous value
 * stays — the shop keeps working from its built-in list.
 * `loaded` (P2-5) is true from the start when a usable cache exists;
 * with an empty cache it turns true when the fetch settles — or after
 * LIVE_WAIT_CAP_MS, so a sleeping Render can never hold a product page
 * on a skeleton forever.
 */
const LIVE_WAIT_CAP_MS = 20000;

export function useLiveProducts(): LiveCatalogue {
  const [live, setLive] = useState<LiveCatalogue>(() => {
    const cached = readCache();
    const hasCache = cached.fresh.length > 0 || Object.keys(cached.priceSync).length > 0;
    return { ...cached, loaded: hasCache };
  });
  useEffect(() => {
    let alive = true;
    let capTimer: ReturnType<typeof setTimeout> | undefined;
    const markLoaded = () =>
      setLive((prev) => (prev.loaded ? prev : { ...prev, loaded: true }));
    capTimer = setTimeout(() => {
      if (alive) markLoaded();
    }, LIVE_WAIT_CAP_MS);
    fetchLiveProducts().then((catalogue) => {
      if (!alive) return;
      if (catalogue) {
        setLive({ ...catalogue, loaded: true });
        writeCache(catalogue);
      } else {
        markLoaded();
      }
    });
    return () => {
      alive = false;
      if (capTimer !== undefined) clearTimeout(capTimer);
    };
  }, []);
  return live;
}
