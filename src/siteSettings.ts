// Site Settings — live values from the Nelly Life admin (Render).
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
  // Demo fillers (src/data/demoProducts.ts) — show the demo products and
  // the demo hero banner while true. Default true; false ONLY when the
  // fetched value is explicitly false or 0.
  showDemo: boolean;
  // Demo catalogue ids to hide, e.g. ["demo-tee-white"]. [] = hide none.
  hiddenDemoIds: string[];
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
  showDemo: true,
  hiddenDemoIds: [],
};

export const RENDER_ORIGIN = 'https://nelly-life.onrender.com';
export const SETTINGS_URL = `${RENDER_ORIGIN}/api/settings`;
export const GATEWAY_URL = 'https://nelly-life-gateway.pages.dev';
const CACHE_KEY = 'neyli-site-settings';
const FETCH_TIMEOUT_MS = 2500;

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

/** Merge a fetched settings object over the defaults, keeping only real values. */
export function sanitizeSettings(raw: unknown): SiteSettings {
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
    // Demo fillers: ON unless the admin explicitly turns them off
    // (false or 0). A missing key, null, or any other value keeps them on.
    showDemo: r.showDemo === false || r.showDemo === 0 ? false : true,
    // Hide-list: only a real array of strings counts; anything else → [].
    hiddenDemoIds: Array.isArray(r.hiddenDemoIds)
      ? r.hiddenDemoIds.filter((x): x is string => typeof x === 'string')
      : [],
  };
}

function readCache(): SiteSettings {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return DEFAULT_SITE_SETTINGS;
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

async function fetchSettings(): Promise<SiteSettings | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(SETTINGS_URL, { signal: ctrl.signal });
    if (!res.ok) return null;
    const data = await res.json();
    const clean = sanitizeSettings(data);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(clean));
    } catch {
      // cache is best-effort only
    }
    return clean;
  } catch {
    return null; // sleeping server / offline — keep the built-in defaults
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns the site settings: cached values (or built-in defaults) instantly,
 * then the live admin values once the background fetch finishes.
 * The page never waits on the network and never shows a broken layout.
 * Also fires the wake-up taps (Vercel + Render) on page load.
 */
export function useSiteSettings(): SiteSettings {
  const [settings, setSettings] = useState<SiteSettings>(() => readCache());
  useEffect(() => {
    let live = true;
    wakeBackends();
    fetchSettings().then((fresh) => {
      if (live && fresh) setSettings(fresh);
    });
    return () => {
      live = false;
    };
  }, []);
  return settings;
}

/** Shop-side delivery fee from settings: free when the subtotal reaches
    the threshold, otherwise the settings fee for the zone. Mirrors the
    server rule (db.ts:2813): free ONLY when min > 0 AND subtotal >= min
    — a min of 0 means free delivery is OFF, not "everything is free". */
export function deliveryFeeFor(
  settings: SiteSettings,
  subtotal: number,
  zone: 'inside' | 'outside',
): number {
  if (subtotal <= 0) return 0;
  if (settings.freeDeliveryMin > 0 && subtotal >= settings.freeDeliveryMin) return 0;
  return zone === 'inside' ? settings.deliveryChargeInside : settings.deliveryChargeOutside;
}
