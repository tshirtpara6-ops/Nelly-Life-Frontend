// Build-time SEO fetch — Nelly Life shop.
// Pulls the admin SEO records (Render /api/seo/resolve) and bakes them
// into src/seoRecords.ts (+ src/seoRecords.json for the postbuild
// injector), plus the shop's real social profile URLs from /api/settings
// (for JSON-LD sameAs — only URLs that are actually set, never invented).
//
// WHY build-time: the public sites are static, and Render sends no CORS
// headers, so the browser CANNOT read the admin API at runtime. Baking
// the records into the build is the only way the deployed HTML carries
// them. Jaber's edits in Settings → SEO Metadata therefore take effect
// on the NEXT deploy of this site (any push rebuilds it).
//
// RESILIENCE: if Render is asleep / unreachable, the previous generated
// files are kept untouched (last good records) and the build proceeds;
// if no previous file exists, empty records are written and the site
// falls back to its built-in static defaults. This script NEVER fails
// the build — it always exits 0.
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RENDER = 'https://nelly-life.onrender.com';
// [type, key] pairs. COLLECTION keys: home / shop / featured.
// CATEGORY is looked up by display name (the API resolves names to
// slugs); PRODUCT by slug.
const TARGETS = [
  ['COLLECTION', 'home'],
  ['COLLECTION', 'shop'],
  ['COLLECTION', 'featured'],
  ['CATEGORY', 'Essential Tee'],
  ['CATEGORY', 'Casual Shirts'],
  ['CATEGORY', 'Knitwear'],
  ['CATEGORY', 'Trousers'],
  ['CATEGORY', 'Panjabi'],
  ['PRODUCT', 'premium-combed-cotton-tee'],
  ['PRODUCT', 'breathable-linen-casual-shirt'],
  ['PRODUCT', 'classic-pique-cotton-polo'],
  ['PRODUCT', 'comfort-stretch-chinos'],
  ['PRODUCT', 'classic-cotton-panjabi'],
];
const TIMEOUT_MS = 15000;

async function fetchJson(url, attempt = 1) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 2000));
      return fetchJson(url, attempt + 1);
    }
    return null;
  }
}

const records = {};
for (const [type, key] of TARGETS) {
  const data = await fetchJson(
    `${RENDER}/api/seo/resolve?type=${encodeURIComponent(type)}&key=${encodeURIComponent(key)}`,
  );
  const seo = data?.seo ?? null;
  if (seo) {
    records[`${type}:${seo.entityKey}`] = seo;
    // CATEGORY lookups are by display name — keep the queried name as an
    // alias so the app can look up by the name it already has.
    if (type === 'CATEGORY' && seo.entityKey.toLowerCase() !== key.toLowerCase()) {
      records[`${type}:${key}`] = seo;
    }
  }
}

// Social links for JSON-LD sameAs: only real, non-empty http(s) URLs.
let socialLinks = [];
const settings = await fetchJson(`${RENDER}/api/settings`);
if (settings) {
  for (const k of ['facebookUrl', 'instagramUrl', 'tiktokUrl', 'youtubeUrl', 'twitterUrl', 'threadsUrl']) {
    const v = typeof settings[k] === 'string' ? settings[k].trim() : '';
    if (/^https?:\/\//.test(v)) socialLinks.push(v);
  }
}


// Hero + demo state for the postbuild og:image pick (P2-18): the real
// Cloudinary hero URL from Settings, and whether demo fillers are on.
// A real hero URL is a non-placeholder https URL; showDemo is false
// ONLY when explicitly false/0 (same rule as sanitizeSettings).
let heroImageUrl = '';
let showDemo = true;
if (settings) {
  const h = typeof settings.heroImageUrl === 'string' ? settings.heroImageUrl.trim() : '';
  if (/^https?:\/\//.test(h) && !/XXX/i.test(h) && !h.includes('example.com')) heroImageUrl = h;
  showDemo = !(settings.showDemo === false || settings.showDemo === 0);
}

const fetchedAt = new Date().toISOString();
const jsonPath = join(ROOT, 'src', 'seoRecords.json');
const hadPrev = existsSync(jsonPath);
if (Object.keys(records).length === 0 && hadPrev) {
  console.log('[seo] fetch failed (Render asleep/offline?) — keeping previous seoRecords.');
  process.exit(0);
}
// If /api/settings could not be read, keep the previous hero/demo values
// rather than resetting them to defaults.
let prevPayload = null;
if (hadPrev) {
  try {
    prevPayload = JSON.parse(readFileSync(jsonPath, 'utf8'));
  } catch {
    prevPayload = null;
  }
}
if (!settings && prevPayload) {
  if (typeof prevPayload.heroImageUrl === 'string') heroImageUrl = prevPayload.heroImageUrl;
  if (typeof prevPayload.showDemo === 'boolean') showDemo = prevPayload.showDemo;
}
const payload = { fetchedAt, records, socialLinks, heroImageUrl, showDemo };
// Builds must be source-reproducible: skip writing when nothing but
// fetchedAt changed (P3-10) — a rebuild with identical records must not
// touch the source files.
if (prevPayload) {
  const { fetchedAt: _prevAt, ...prevRest } = prevPayload;
  const { fetchedAt: _newAt, ...newRest } = payload;
  if (JSON.stringify(prevRest) === JSON.stringify(newRest)) {
    console.log('[seo] records/social/hero unchanged — keeping previous seoRecords.');
    process.exit(0);
  }
}
writeFileSync(jsonPath, JSON.stringify(payload, null, 2) + '\n');
const ts = `// AUTO-GENERATED by scripts/fetch-seo.mjs — do not edit by hand.
// SEO records from the admin (Render /api/seo/resolve), baked in at build
// time. Rewritten only when the records, social links or hero/demo state
// actually change (a rebuild with identical data keeps the previous file,
// so builds stay source-reproducible); if the fetch fails, the previous
// file is kept. Empty records = the site uses its built-in static defaults.
export interface SeoRecord {
  entityType: string;
  entityKey: string;
  hasCustomSeo: boolean;
  metaTitle: string;
  metaDescription: string;
  keywords: string;
  robots: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogType: string;
  twitterCard: string;
}
export const SEO_FETCHED_AT: string | null = ${JSON.stringify(fetchedAt)};
export const SEO_RECORDS: Record<string, SeoRecord> = ${JSON.stringify(records, null, 2)};
export const SEO_SOCIAL_LINKS: string[] = ${JSON.stringify(socialLinks)};
export const SEO_HERO_IMAGE_URL: string = ${JSON.stringify(heroImageUrl)};
export const SEO_SHOW_DEMO: boolean = ${JSON.stringify(showDemo)};
`;
writeFileSync(join(ROOT, 'src', 'seoRecords.ts'), ts);
console.log(`[seo] wrote ${Object.keys(records).length} record(s) + ${socialLinks.length} social link(s) (fetched ${fetchedAt})`);
