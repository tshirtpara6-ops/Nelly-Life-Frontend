// Site Settings — live values from the Neyli Life admin (Render).
// Copied pattern from the gateway (fixed/src/siteSettings.ts):
// FALLBACK FIRST — the shop renders instantly from DEFAULT_SITE_SETTINGS.
// The fetch runs in the background with a short timeout (Render free
// sleeps), and only replaces a value when the fetched value is real —
// placeholder values from the admin database (e.g. "01XXXXXXXXX",
// "support@example.com", "+880 1XXX-XXXXXX") are ignored so they can
// never leak onto the site. The last good fetch is cached in localStorage.
//
// DELIVERY FEES — fallback defaults Dhaka ৳80 / outside ৳130 (the values
// in the shop code today AND in live Render /api/settings, verified
// 2026-11-29). This resolves the old 60/120 vs 80/130 conflict: the live
// settings win when they arrive, and Jaber sets the real numbers herself
// in admin Settings. FREE_DELIVERY_MIN default ৳1300 (the gateway
// trust-line value; the server DOES apply the threshold — free only
// when min > 0 AND subtotal >= min, 0 = off, db.ts:2813 — so the shop
// shows its own totals and the confirmation always shows the server's
// authoritative numbers).
// bKash/Nagad numbers: shown ONLY when real. Live /api/settings today
// returns "01XXXXXXXXX" placeholders, so the checkout shows a notice
// instead of a number until Jaber sets the real ones in admin Settings.

import { useEffect, useState } from 'react';

export interface SiteSettings {
  storeName: string;
  heroImageUrl: string; // '' = use the first product photo (built-in default)
  heroEyebrowBn: string;
  heroEyebrowEn: string;
  heroHeadlineBn: string;
  heroHeadlineEn: string;
  heroSubBn: string;
  heroSubEn: string;
  heroButtonBn: string;
  heroButtonEn: string;
  brandTagline: string;
  brandTaglineBn: string;
  announcementEnabled: boolean;
  announcementTextBn: string;
  announcementTextEn: string;
  whatsappNumber: string; // digits only, e.g. 8801840385567
  contactPhone: string; // display form, e.g. 01840-385567
  contactEmail: string;
  shopAddress: string;
  // Delivery — settings-driven; fallbacks are the verified 80/130.
  deliveryChargeInside: number;
  deliveryChargeOutside: number;
  freeDeliveryMin: number; // subtotal >= this → ৳0 delivery (shop-side)
  // Free-delivery master switch from admin Settings (Jaber, 2026-12-02):
  // OFF = no free delivery anywhere on the shop. Default true.
  freeDeliveryEnabled: boolean;
  // Manual payments — numbers shown ONLY when real (no placeholder).
  bkashNumber: string; // '' = not set yet
  bkashInstructions: string;
  nagadNumber: string; // '' = not set yet
  nagadInstructions: string;
  // Social profile URLs. NO fallbacks — every icon shows only when a
  // real URL is set in admin Settings (empty = icon hidden), same as
  // TikTok/YouTube/X/Threads. Never link a guessed handle: the old
  // instagram.com/neyliilife fallback was unverified.
  facebookUrl: string;
  instagramUrl: string;
  tiktokUrl: string;
  youtubeUrl: string;
  twitterUrl: string;
  threadsUrl: string;
  // Developer Mode (Jaber, 2026-11-30) — the single master switch.
  // MODE-EXCLUSIVE: ON = development: the storefront shows ONLY demo
  // content (the 5 built-in demo products + the demo fillers); real
  // products are HIDDEN, not converted to demo. OFF = live: ONLY real
  // products show, demos hidden everywhere. There is NO per-item hide
  // anymore — hiddenDemoIds is gone.
  // BROWSER-LOCAL (Rule 10, 2026-11-30): the mode lives ONLY in
  // Jaber's admin-logged-in browser, via a server-issued preview
  // token (see PREVIEW_TOKEN_KEY below) — NEVER a global server
  // switch. The built-in default is OFF (fail closed): developerMode
  // turns true ONLY from a fresh token-validated fetch.
  // showDemo is the server's old name for the same value — kept as an
  // alias on the way OUT (always = developerMode). It is NEVER read
  // as an input that can turn the mode on: the live server still
  // returns showDemo:true globally, so only the token-gated
  // developerMode flag counts.
  developerMode: boolean;
  showDemo: boolean; // alias of developerMode — always the same value
  // Default theme from admin Settings → সাইট ডিজাইন (P2-21): 'light'
  // unless Jaber picks 'dark'. Only decides the FIRST-visit look — a
  // visitor's stored 'neyli-theme' choice always overrides it, and an
  // absent value (old API) means light, exactly as today.
  defaultTheme: 'light' | 'dark';
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  storeName: 'Neyli Life',
  heroImageUrl: '',
  heroEyebrowBn: 'প্রিমিয়াম ওয়ারড্রোব — ঢাকা',
  heroEyebrowEn: 'PREMIUM WARDROBE — DHAKA',
  heroHeadlineBn: 'বিলাস,\nপ্রতিদিন',
  heroHeadlineEn: 'LUXURY,\nEVERY DAY',
  heroSubBn: 'নরম সুতি, যত্নে বানানো।',
  heroSubEn: 'Soft cotton, made with care.',
  heroButtonBn: 'এখনই কিনুন',
  heroButtonEn: 'SHOP NOW',
  brandTagline: 'Refined Everyday Wardrobe',
  brandTaglineBn: 'পরিমার্জিত প্রতিদিনের পোশাক',
  announcementEnabled: false,
  announcementTextBn: '',
  announcementTextEn: '',
  whatsappNumber: '8801840385567',
  contactPhone: '01840-385567',
  contactEmail: 'neylilife@gmail.com',
  shopAddress: 'Mohammadpur, Dhaka 1207',
  deliveryChargeInside: 80,
  deliveryChargeOutside: 130,
  freeDeliveryMin: 1300,
  freeDeliveryEnabled: true,
  bkashNumber: '',
  bkashInstructions: '',
  nagadNumber: '',
  nagadInstructions: '',
  facebookUrl: '',
  instagramUrl: '',
  tiktokUrl: '',
  youtubeUrl: '',
  twitterUrl: '',
  threadsUrl: '',
  developerMode: false,
  showDemo: false,
  defaultTheme: 'light',
};

export const RENDER_ORIGIN = 'https://nelly-life.onrender.com';
export const SETTINGS_URL = `${RENDER_ORIGIN}/api/settings`;
export const GATEWAY_URL = 'https://nelly-life-gateway.pages.dev';
const CACHE_KEY = 'neyli-site-settings';
const FETCH_TIMEOUT_MS = 2500;
// Retry (P2-1, mirrored from the gateway): when the first attempt hits
// the cold-start wall, try once more a few seconds later with a longer
// timeout — the page keeps showing cached values meanwhile.
const FETCH_RETRY_DELAY_MS = 3500;
const FETCH_RETRY_TIMEOUT_MS = 8000;
// Settle retry (2026-12-03, cold-Render checkout bug): while fresh
// settings have never landed, keep trying every 15s — Render free
// needs 30–60s to wake from sleep, far longer than one 8s retry.
const SETTLE_RETRY_MS = 15000;
// Re-validation (P2-4): while a preview token is stored, re-check every
// few minutes — if Developer Mode was toggled OFF (token revoked), an
// open tab drops the demos promptly instead of only on reload.
const REVALIDATE_INTERVAL_MS = 180000;

// PREVIEW TOKEN — Developer Mode is BROWSER-LOCAL (Rule 10, Jaber
// 2026-11-30): the mode lives ONLY in Jaber's admin-logged-in browser.
// The server issues a 64-char hex token; this browser stores it in
// localStorage (separately on each origin) and sends it as ?preview=
// on the settings fetch. The server returns developerMode:true ONLY
// when the token is valid (exists, not revoked, not expired);
// otherwise it returns false. The public /api/settings NEVER returns
// true without a valid token — demos must NEVER leak to customers.
// The token itself is inert without server validation, so storing it
// is safe; it is what makes preview survive refresh / back-forward /
// deep links in her browser.
export const PREVIEW_TOKEN_KEY = 'neyli-preview-token';
const PREVIEW_TOKEN_RE = /^[0-9a-f]{64}$/i;

/** The stored preview token, or null when none is stored (or the
    stored value is malformed — a malformed value counts as absent). */
export function getPreviewToken(): string | null {
  try {
    const v = localStorage.getItem(PREVIEW_TOKEN_KEY);
    return v && PREVIEW_TOKEN_RE.test(v.trim()) ? v.trim() : null;
  } catch {
    return null;
  }
}

/** Store a preview token (64-char hex only). Returns false and stores
    nothing when the value is malformed. */
export function storePreviewToken(token: string): boolean {
  if (!PREVIEW_TOKEN_RE.test(token.trim())) return false;
  try {
    localStorage.setItem(PREVIEW_TOKEN_KEY, token.trim());
    return true;
  } catch {
    return false;
  }
}

/** Drop the stored preview token (self-healing: the server said the
    token is revoked/expired). */
export function clearPreviewToken(): void {
  try {
    localStorage.removeItem(PREVIEW_TOKEN_KEY);
  } catch {
    // storage unavailable — nothing to clear
  }
}

/** Prime the preview token from ?preview= in the URL (the admin shares
    a preview link with Jaber): store it, then IMMEDIATELY strip it
    from the address bar via history.replaceState, so it cannot be
    copied from the URL afterwards. Other query params and the hash
    are preserved. Returns the token when one was primed, else null.
    Safe to call with no window (no-op). */
export function primePreviewTokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get('preview');
    if (!param) return null;
    const ok = storePreviewToken(param);
    url.searchParams.delete('preview');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    return ok ? param.trim() : null;
  } catch {
    return null;
  }
}

/** Append ?preview=<stored token> to a URL (inserted before any #
    fragment), for cross-origin links (shop ↔ gateway) so preview
    survives the hop. Returns the URL unchanged when no token is
    stored — customers' links never carry a token. */
export function withPreviewUrl(rawUrl: string): string {
  const token = getPreviewToken();
  if (!token) return rawUrl;
  const hashIdx = rawUrl.indexOf('#');
  const base = hashIdx === -1 ? rawUrl : rawUrl.slice(0, hashIdx);
  const hash = hashIdx === -1 ? '' : rawUrl.slice(hashIdx);
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}preview=${encodeURIComponent(token)}${hash}`;
}

/** The gateway (front-door) URL for this browser — with ?preview=
    while preview is active, so Jaber's browser stays in preview
    across origins. */
export function gatewayUrl(): string {
  return withPreviewUrl(GATEWAY_URL);
}

// WAKE-UP — feather-light, copied from the gateway: on every visit this
// quietly taps the backends awake in the background (fire-and-forget,
// never waited on, never shown). Vercel (static, CDN-served) + Render
// /api/health with NO timeout on purpose — the settings fetch gives up
// after 2.5s, which can kill the wake before Render finishes starting.
// Customer links never depend on it: the page renders from built-in
// defaults even while Render sleeps.
export const VERCEL_URL = 'https://nelly-life-six.vercel.app/';
export const RENDER_HEALTH_URL = `${RENDER_ORIGIN}/api/health`;
export function wakeBackends(): void {
  try {
    fetch(VERCEL_URL, { mode: 'no-cors', keepalive: true, cache: 'no-store' }).catch(() => {});
    fetch(RENDER_HEALTH_URL, { mode: 'no-cors', keepalive: true, cache: 'no-store' }).catch(() => {});
  } catch {
    // the wake-up must never touch the page
  }
}

function isRealText(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const s = v.trim();
  if (!s) return false;
  if (s.includes('XXX') || s.includes('xxx')) return false;
  if (s.includes('example.com')) return false;
  return true;
}

function isRealUrl(v: unknown): v is string {
  return isRealText(v) && /^https?:\/\//i.test(v.trim());
}

function isRealWhatsapp(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const digits = v.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15 && !/X/i.test(v);
}

/** A payment number is real only if it has no placeholder X's and looks
    like a Bangladeshi mobile number (11 digits starting 01, or 13
    starting 8801). "01XXXXXXXXX" fails this and is treated as unset. */
function isRealPaymentNumber(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const d = v.replace(/\D/g, '');
  if (/X/i.test(v)) return false;
  return /^01[3-9]\d{8}$/.test(d) || /^8801[3-9]\d{8}$/.test(d);
}

function isRealMoney(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

/** Merge a fetched settings object over the defaults, keeping only real values.
    `opts.fromCache` marks a value read from the localStorage cache: the
    CACHE RULE (Rule 10) forces developerMode:false for any cached value
    — the cache holds the real-mode baseline only, and only a FRESH
    token-validated fetch may yield true. Developer Mode is true ONLY
    when the payload explicitly carries developerMode true/1; a missing
    flag, or the old showDemo:true on its own, never turns it on (fail
    closed — the live server still returns showDemo:true globally). */
export function sanitizeSettings(raw: unknown, opts?: { fromCache?: boolean }): SiteSettings {
  const d = DEFAULT_SITE_SETTINGS;
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const text = (key: keyof SiteSettings, fallback: string) =>
    isRealText(r[key]) ? (r[key] as string).trim() : fallback;
  const money = (key: 'deliveryChargeInside' | 'deliveryChargeOutside' | 'freeDeliveryMin') =>
    isRealMoney(r[key]) ? (r[key] as number) : d[key];
  return {
    storeName: text('storeName', d.storeName),
    heroImageUrl: isRealUrl(r.heroImageUrl) ? (r.heroImageUrl as string).trim() : '',
    heroEyebrowBn: text('heroEyebrowBn', d.heroEyebrowBn),
    heroEyebrowEn: text('heroEyebrowEn', d.heroEyebrowEn),
    heroHeadlineBn: text('heroHeadlineBn', d.heroHeadlineBn),
    heroHeadlineEn: text('heroHeadlineEn', d.heroHeadlineEn),
    heroSubBn: text('heroSubBn', d.heroSubBn),
    heroSubEn: text('heroSubEn', d.heroSubEn),
    heroButtonBn: text('heroButtonBn', d.heroButtonBn),
    heroButtonEn: text('heroButtonEn', d.heroButtonEn),
    brandTagline: text('brandTagline', d.brandTagline),
    brandTaglineBn: text('brandTaglineBn', d.brandTaglineBn),
    announcementEnabled: r.announcementEnabled === true || r.announcementEnabled === 1,
    announcementTextBn: text('announcementTextBn', ''),
    announcementTextEn: text('announcementTextEn', ''),
    whatsappNumber: isRealWhatsapp(r.whatsappNumber)
      ? (r.whatsappNumber as string).replace(/\D/g, '')
      : d.whatsappNumber,
    contactPhone: text('contactPhone', d.contactPhone),
    contactEmail: text('contactEmail', d.contactEmail),
    shopAddress: text('shopAddress', d.shopAddress),
    deliveryChargeInside: money('deliveryChargeInside'),
    deliveryChargeOutside: money('deliveryChargeOutside'),
    freeDeliveryMin: money('freeDeliveryMin'),
    // Missing flag = ON (default), so old server payloads keep today's
    // behaviour; only an explicit false/0 turns it off.
    freeDeliveryEnabled: r.freeDeliveryEnabled !== false && r.freeDeliveryEnabled !== 0,
    bkashNumber: isRealPaymentNumber(r.bkashNumber) ? (r.bkashNumber as string).trim() : '',
    bkashInstructions: text('bkashInstructions', ''),
    nagadNumber: isRealPaymentNumber(r.nagadNumber) ? (r.nagadNumber as string).trim() : '',
    nagadInstructions: text('nagadInstructions', ''),
    facebookUrl: isRealUrl(r.facebookUrl) ? (r.facebookUrl as string).trim() : '',
    instagramUrl: isRealUrl(r.instagramUrl) ? (r.instagramUrl as string).trim() : '',
    tiktokUrl: isRealUrl(r.tiktokUrl) ? (r.tiktokUrl as string).trim() : '',
    youtubeUrl: isRealUrl(r.youtubeUrl) ? (r.youtubeUrl as string).trim() : '',
    twitterUrl: isRealUrl(r.twitterUrl) ? (r.twitterUrl as string).trim() : '',
    threadsUrl: isRealUrl(r.threadsUrl) ? (r.threadsUrl as string).trim() : '',
    // Default theme: only an explicit 'dark' from the server turns it
    // dark — anything else (missing, old API, bad value) stays light.
    defaultTheme: r.defaultTheme === 'dark' ? 'dark' : 'light',
    // Developer Mode: true ONLY from an explicit developerMode true/1
    // in a FRESH fetch — never from the cache, never from a missing
    // flag, never from the old showDemo value. showDemo is the alias
    // out — always the same value as developerMode.
    ...(() => {
      if (opts?.fromCache) return { developerMode: false, showDemo: false };
      const developerMode = r.developerMode === true || r.developerMode === 1;
      return { developerMode, showDemo: developerMode };
    })(),
  };
}

export function readCache(): SiteSettings {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return DEFAULT_SITE_SETTINGS;
    // A cached value can NEVER turn Developer Mode on (Rule 10) —
    // even a stale cache written before this rule, or hand-edited to
    // developerMode:true, resolves to the real-mode baseline here.
    return sanitizeSettings(JSON.parse(raw), { fromCache: true });
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export async function fetchSettings(timeoutMs: number = FETCH_TIMEOUT_MS): Promise<SiteSettings | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // The stored preview token rides on the settings fetch; without
    // it the server always answers developerMode:false.
    const token = getPreviewToken();
    const url = token ? `${SETTINGS_URL}?preview=${encodeURIComponent(token)}` : SETTINGS_URL;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const data = await res.json();
    const clean = sanitizeSettings(data);
    // Self-healing: a token was sent but the server says live mode —
    // the token is revoked/expired: drop it so later fetches stop
    // sending a dead token and the demos vanish.
    if (token && !clean.developerMode) clearPreviewToken();
    try {
      // CACHE RULE: the cache NEVER holds developerMode:true — store
      // the real-mode baseline only.
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ ...clean, developerMode: false, showDemo: false }),
      );
    } catch {
      // cache is best-effort only
    }
    return clean;
  } catch {
    return null; // sleeping server / offline — keep the real-mode baseline; never show demos from a failed fetch
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns the site settings: cached values (or built-in defaults) instantly,
 * then the live admin values once the background fetch finishes.
 * The page never waits on the network and never shows a broken layout.
 * Also fires the wake-up taps (Vercel + Render) on page load.
 * Developer Mode starts OFF (fail closed) and turns on ONLY when a fresh
 * token-validated fetch says so — see fetchSettings / Rule 10.
 * `loaded` turns true only once FRESH settings have landed — a
 * failed fetch never sets it. Callers use it to avoid judging a
 * product "not found" while settings are still in flight (P2-5), and
 * to avoid treating the OFF default as "live mode" (2026-12-03:
 * the old code set loaded=true after a failed retry, and App's cart
 * guard then wiped every demo line from the cart while Render was
 * still waking — demo checkout died with "পণ্যটি এখনো প্রস্তুত নয়"
 * before the customer ever tapped).
 * Settings are re-validated when the tab becomes visible / focused and
 * every few minutes while a preview token is stored (P2-4), so toggling
 * Developer Mode OFF drops the demos (and blocks demo ordering) in an
 * already-open tab; a failed re-validation keeps the last good values
 * and never turns the mode on.
 */
export function useSiteSettings(): { settings: SiteSettings; loaded: boolean } {
  const [settings, setSettings] = useState<SiteSettings>(() => readCache());
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    // Prime the preview token from the URL BEFORE the settings fetch,
    // so the token rides on the very first fetch of this visit.
    primePreviewTokenFromUrl();
    wakeBackends();
    // One attempt; returns true when fresh settings landed.
    const run = (timeoutMs: number): Promise<boolean> =>
      fetchSettings(timeoutMs).then((fresh) => {
        if (live && fresh) setSettings(fresh);
        return !!fresh;
      });
    // Keep trying until fresh settings land (2026-12-03, cold-Render
    // checkout bug): Render free takes 30–60s to wake, far longer than
    // the first 2.5s attempt plus one 8s retry. `loaded` stays FALSE
    // until a fresh fetch actually succeeds — never set it on a
    // failed attempt. One gentle attempt every 15s until the server
    // answers; the 3-minute poll + focus/visibility checks take over
    // once fresh settings have landed.
    const scheduleSettleRetry = (delayMs: number) => {
      if (retryTimer !== undefined) clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        run(FETCH_RETRY_TIMEOUT_MS).then((ok) => {
          if (!live) return;
          if (ok) setLoaded(true);
          else scheduleSettleRetry(SETTLE_RETRY_MS);
        });
      }, delayMs);
    };
    const runWithRetry = () =>
      run(FETCH_TIMEOUT_MS).then((ok) => {
        if (!live) return;
        if (ok) {
          setLoaded(true);
          return;
        }
        // First attempt hit the cold-start wall — try again a few
        // seconds later, with a longer timeout (P2-1), then keep
        // trying until the server answers. Still fire-and-forget:
        // the page keeps showing cached values meanwhile.
        scheduleSettleRetry(FETCH_RETRY_DELAY_MS);
      });
    runWithRetry();
    const revalidate = () => {
      if (!live) return;
      run(FETCH_TIMEOUT_MS).then((ok) => {
        if (!ok && live) {
          // Same settle loop: a sleeping server gets retried until it
          // answers, instead of waiting for the next 3-minute poll.
          // A failed re-validation keeps the last good values and
          // never turns the mode on — `loaded` is already true by
          // then, so nothing here can wipe a demo cart.
          scheduleSettleRetry(FETCH_RETRY_DELAY_MS);
        }
      });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') revalidate();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', revalidate);
    pollTimer = setInterval(() => {
      if (getPreviewToken()) revalidate();
    }, REVALIDATE_INTERVAL_MS);
    return () => {
      live = false;
      if (retryTimer !== undefined) clearTimeout(retryTimer);
      if (pollTimer !== undefined) clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', revalidate);
    };
  }, []);
  return { settings, loaded };
}

/** Free delivery is ON only when the admin switch is on AND a threshold
    is set (min > 0). OFF = switch false OR min 0 — the old "type 0 to
    turn it off" behaviour is preserved alongside the switch. */
export function freeDeliveryActive(settings: SiteSettings): boolean {
  return settings.freeDeliveryEnabled !== false && settings.freeDeliveryMin > 0;
}

/** Order-level free delivery (Jaber, 2026-12-02) — the ONE shop-side
    rule, mirroring the server (admin db.ts isFreeDeliveryOrder): the
    master switch must be ON and a threshold set; then the order ships
    free when the subtotal reaches the threshold OR every item is a
    free-delivery product. Master switch OFF means no free delivery
    anywhere, even for flagged products. */
export function orderShipsFree(
  settings: SiteSettings,
  subtotal: number,
  allItemsFree = false,
): boolean {
  return (
    subtotal > 0 &&
    freeDeliveryActive(settings) &&
    (subtotal >= settings.freeDeliveryMin || allItemsFree)
  );
}

/** Shop-side delivery fee from settings: free when the subtotal reaches
    the threshold OR every item is a free-delivery product, otherwise the
    settings fee for the zone. Mirrors the server rule (db.ts
    isFreeDeliveryOrder): free ONLY when the switch is ON and min > 0
    AND (subtotal >= min OR all items free) — a min of 0, or the switch
    OFF, means free delivery is OFF, not "everything is free". */
export function deliveryFeeFor(
  settings: SiteSettings,
  subtotal: number,
  zone: 'inside' | 'outside',
  allItemsFree = false,
): number {
  if (subtotal <= 0) return 0;
  if (orderShipsFree(settings, subtotal, allItemsFree)) return 0;
  return zone === 'inside' ? settings.deliveryChargeInside : settings.deliveryChargeOutside;
}
