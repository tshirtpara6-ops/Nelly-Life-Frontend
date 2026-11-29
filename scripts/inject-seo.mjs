// Post-build SEO injection — Nelly Life shop home page.
// Rewrites dist/index.html with the baked-in admin SEO records
// (src/seoRecords.json, written by scripts/fetch-seo.mjs): <title>,
// description, keywords, robots, canonical, Open Graph, Twitter Card,
// and JSON-LD (Organization + WebSite).
//
// PRECEDENCE (deliberate): a COLLECTION record is applied ONLY when
// Jaber customised it in Settings (hasCustomSeo). The admin's built-in
// COLLECTION defaults still name the OLD catalogue (Supima tees, linen
// overshirts), while the static copy in index.html names the CURRENT
// products — so the static copy stays until she edits the record, at
// which point her edit wins on the next build. PRODUCT / CATEGORY
// defaults are generated from live product data, so they apply as-is.
//
// og:image precedence (same as the runtime hero in App.tsx), from the
// values fetch-seo.mjs baked into src/seoRecords.json:
// 1. the real hero image from admin Settings (Cloudinary URL) — always wins;
// 2. the demo hero banner, ONLY while demo fillers are on (showDemo) and
//    no real hero is set;
// 3. otherwise the first real product photo (cotton tee).
// The admin record's ogImage is an admin-repo path (/src/assets/…) that
// does not exist on this origin, so it is never used verbatim. If no
// candidate is found, og:image is omitted rather than pointing at a
// broken URL.
//
// NEVER fails the build — any error leaves dist/index.html untouched.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://nelly-life-six.vercel.app';
const STORE_NAME = 'Neyli Life';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getMeta(html, attr, name) {
  const m = html.match(
    new RegExp(`<meta\\s[^>]*?${attr}="${name}"[^>]*?content="([^"]*)"[^>]*?>`, 'i'),
  );
  return m ? m[1] : null;
}

function upsertMeta(html, attr, name, content) {
  const tag = `<meta ${attr}="${name}" content="${esc(content)}" />`;
  const re = new RegExp(`<meta\\s[^>]*?${attr}="${name}"[^>]*?>`, 'i');
  if (re.test(html)) return html.replace(re, tag);
  return html.replace(/<\/title>/i, `</title>\n    ${tag}`);
}

function upsertLink(html, rel, href) {
  const tag = `<link rel="${rel}" href="${esc(href)}" />`;
  const re = new RegExp(`<link\\s[^>]*?rel="${rel}"[^>]*?>`, 'i');
  if (re.test(html)) return html.replace(re, tag);
  return html.replace(/<\/title>/i, `</title>\n    ${tag}`);
}

try {
  const distHtml = join(ROOT, 'dist', 'index.html');
  if (!existsSync(distHtml)) {
    console.log('[seo-inject] no dist/index.html — skipping.');
    process.exit(0);
  }
  let html = readFileSync(distHtml, 'utf8');

  const recordsPath = join(ROOT, 'src', 'seoRecords.json');
  const payload = existsSync(recordsPath) ? JSON.parse(readFileSync(recordsPath, 'utf8')) : { records: {}, socialLinks: [] };
  const rec = payload.records?.['COLLECTION:home'] ?? null;
  const socialLinks = payload.socialLinks ?? [];

  // Existing static values are the defaults; a custom admin record wins.
  const existingTitle =
    html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? `${STORE_NAME} — Refined Everyday Wardrobe`;
  const title = rec?.hasCustomSeo && rec.metaTitle ? rec.metaTitle : existingTitle;
  const description =
    rec?.hasCustomSeo && rec.metaDescription
      ? rec.metaDescription
      : getMeta(html, 'name', 'description') || '';
  const keywords = rec?.hasCustomSeo && rec.keywords ? rec.keywords : null;
  const robots = rec?.hasCustomSeo && rec.robots ? rec.robots : 'index, follow';
  const ogTitle = rec?.hasCustomSeo && rec.ogTitle ? rec.ogTitle : getMeta(html, 'property', 'og:title') || title;
  const ogDescription =
    rec?.hasCustomSeo && rec.ogDescription ? rec.ogDescription : getMeta(html, 'property', 'og:description') || description;
  const ogType = rec?.hasCustomSeo && rec.ogType ? rec.ogType : getMeta(html, 'property', 'og:type') || 'website';
  const twitterCard =
    rec?.hasCustomSeo && rec.twitterCard ? rec.twitterCard : 'summary_large_image';

  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${esc(title)}</title>`);
  html = upsertMeta(html, 'name', 'description', description);
  if (keywords) html = upsertMeta(html, 'name', 'keywords', keywords);
  html = upsertMeta(html, 'name', 'robots', robots);
  html = upsertLink(html, 'canonical', `${ORIGIN}/`);
  html = upsertMeta(html, 'property', 'og:title', ogTitle);
  html = upsertMeta(html, 'property', 'og:description', ogDescription);
  html = upsertMeta(html, 'property', 'og:type', ogType);
  html = upsertMeta(html, 'property', 'og:url', `${ORIGIN}/`);
  html = upsertMeta(html, 'property', 'og:site_name', STORE_NAME);

  // og:image — real Settings hero first, demo banner only while demos
  // are on, else the first real product photo.
  const assetsDir = join(ROOT, 'dist', 'assets');
  const heroImageUrl =
    typeof payload.heroImageUrl === 'string' && /^https?:\/\//.test(payload.heroImageUrl)
      ? payload.heroImageUrl
      : '';
  const showDemo = payload.showDemo !== false;
  let ogImage = heroImageUrl || null;
  if (!ogImage && existsSync(assetsDir)) {
    const files = readdirSync(assetsDir);
    const banner = files.find((f) => f.startsWith('demo-hero-banner-') && /\.jpe?g$/i.test(f));
    const product = files.find((f) => f.startsWith('cotton_tee_white-') && /\.jpe?g$/i.test(f));
    const pick = (showDemo ? banner : null) ?? product ?? null;
    if (pick) ogImage = `${ORIGIN}/assets/${pick}`;
  }
  if (ogImage) {
    html = upsertMeta(html, 'property', 'og:image', ogImage);
    html = upsertMeta(html, 'name', 'twitter:image', ogImage);
  }
  html = upsertMeta(html, 'name', 'twitter:card', twitterCard);
  html = upsertMeta(html, 'name', 'twitter:title', ogTitle);
  html = upsertMeta(html, 'name', 'twitter:description', ogDescription);

  // JSON-LD: Organization + WebSite (sameAs only with real profile URLs).
  if (!html.includes('neyli-jsonld')) {
    const org = {
      '@type': 'Organization',
      name: STORE_NAME,
      url: `${ORIGIN}/`,
      logo: `${ORIGIN}/assets/aistudio/nylilifeicon_for_light_b_6da83587.svg`,
    };
    if (socialLinks.length > 0) org.sameAs = socialLinks;
    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        org,
        { '@type': 'WebSite', name: STORE_NAME, url: `${ORIGIN}/`, inLanguage: 'bn' },
      ],
    };
    const script = `    <script type="application/ld+json" id="neyli-jsonld">\n${JSON.stringify(jsonLd, null, 2)}\n    </script>\n`;
    html = html.replace(/<\/head>/i, `${script}  </head>`);
  }

  writeFileSync(distHtml, html);
  console.log(
    `[seo-inject] shop home meta injected (title="${title.slice(0, 60)}", customRecord=${Boolean(rec?.hasCustomSeo)}, ogImage=${ogImage ?? 'none'})`,
  );
} catch (err) {
  console.log(`[seo-inject] skipped (non-fatal): ${err?.message ?? err}`);
  process.exit(0);
}
