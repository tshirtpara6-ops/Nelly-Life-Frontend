// Site Settings — live values from the Nelly Life admin (Render).
// The admin panel (/secure-admin > Settings > সাইট ডিজাইন) stores these in
// its database; the public site fetches them from /api/settings.
//
// FALLBACK FIRST: the page renders instantly from DEFAULT_SITE_SETTINGS.
// The fetch runs in the background with a short timeout (Render free sleeps),
// and only replaces a value when the fetched value is real — placeholder
// values from the admin database (e.g. "01XXXXXXXXX", "support@example.com",
// "+880 1XXX-XXXXXX") are ignored so they can never leak onto the site.
// The last good fetch is cached in localStorage for the next visit.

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
};

export const SETTINGS_URL = 'https://nelly-life.onrender.com/api/settings';
const CACHE_KEY = 'neyli-site-settings';
const FETCH_TIMEOUT_MS = 2500;

// WAKE-UP — feather-light, nothing heavy added to the page: on every visit
// this quietly taps Vercel awake in the background (fire-and-forget, never
// waited on, never shown). The Render admin is already woken by the settings
// fetch below, so both backends are warm by the time anything needs them.
export const VERCEL_URL = 'https://nelly-life-six.vercel.app/';
// GATEWAY_URL — the Cloudflare front page, the brand's home. On this shop,
// Home and the logo always go back to the Gateway (Jaber, 2026-11-29).
export const GATEWAY_URL = 'https://nelly-life-gateway.pages.dev';
function wakeVercel(): void {
  try {
    fetch(VERCEL_URL, { mode: 'no-cors', keepalive: true, cache: 'no-store' }).catch(() => {});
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

/** Merge a fetched settings object over the defaults, keeping only real values. */
export function sanitizeSettings(raw: unknown): SiteSettings {
  const d = DEFAULT_SITE_SETTINGS;
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const text = (key: keyof SiteSettings, fallback: string) =>
    isRealText(r[key]) ? (r[key] as string).trim() : fallback;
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
 */
export function useSiteSettings(): SiteSettings {
  const [settings, setSettings] = useState<SiteSettings>(() => readCache());
  useEffect(() => {
    let live = true;
    wakeVercel();
    fetchSettings().then((fresh) => {
      if (live && fresh) setSettings(fresh);
    });
    return () => {
      live = false;
    };
  }, []);
  return settings;
}
