// Runtime SEO for the shop SPA — updates document meta on route change.
// Source of truth: the admin SEO records baked in at build time
// (src/seoRecords.ts, via scripts/fetch-seo.mjs). There is NO runtime
// fetch: Render sends no CORS headers, so the browser cannot read the
// admin API. Jaber's edits in Settings → SEO Metadata take effect on
// the NEXT deploy of this site (any push rebuilds it).
//
// PRECEDENCE (deliberate): a COLLECTION record applies only when Jaber
// customised it in Settings (hasCustomSeo) — the admin's built-in
// COLLECTION defaults still name the OLD catalogue, while the static
// copy names the current products. PRODUCT / CATEGORY records apply
// as-is: their defaults are generated from the live product data, so
// they are accurate. Demo products get noindex + NO structured data.
// Hash routes (#/shop, #/product/…) all share ONE document URL, so
// canonical / og:url are the shop root on every route — the admin's
// /products/<slug> canonicals point at admin paths that do not exist
// on this origin, so they are never used verbatim.
import { SEO_RECORDS, SEO_SOCIAL_LINKS, type SeoRecord } from '../seoRecords';
import type { Product } from '../data/products';

export const SHOP_ORIGIN = 'https://nelly-life-six.vercel.app';
export const STORE_NAME = 'Neyli Life';

export type SeoRoute =
  | { view: 'home' }
  | { view: 'shop'; category?: string; audience?: string; group?: string }
  | { view: 'product'; slug: string }
  | { view: 'checkout' }
  | { view: 'track-order' }
  | { view: 'policy'; slug: string };

export interface PageSeo {
  title: string;
  description: string;
  keywords?: string;
  robots: string;
  ogTitle: string;
  ogDescription: string;
  ogType: string;
  ogImage?: string;
  /** JSON-LD object for the page, or null to remove any page JSON-LD. */
  jsonLd: unknown | null;
}

// Static home copy — mirrors index.html (the postbuild injector keeps
// the same values in the served HTML). Used to restore home meta after
// navigating back from a product/category page.
const HOME_STATIC: PageSeo = {
  title: 'Neyli Life — Refined Everyday Wardrobe | ঢাকা',
  description:
    'Neyli Life — Where luxury meets everyday style, and pure comfort is always in fashion. Combed cotton tees, linen shirts, polos, chinos and panjabis. Cash on Delivery. Order on the website.',
  robots: 'index, follow',
  ogTitle: 'Neyli Life — Refined Everyday Wardrobe',
  ogDescription:
    'Where luxury meets everyday style, and pure comfort is always in fashion. Combed cotton tees, linen shirts, polos, chinos and panjabis. Cash on Delivery — order on the website.',
  ogType: 'website',
  jsonLd: null, // filled below (org + website graph)
};

const AUDIENCE_LABELS: Record<string, string> = {
  men: 'Men',
  women: 'Women',
  teens: 'Teens',
  kids: 'Kids',
  'teens-boys': 'Teen Boys',
  'teens-girls': 'Teen Girls',
  'kids-boys': 'Boys',
  'kids-girls': 'Girls',
};

function record(key: string): SeoRecord | undefined {
  return SEO_RECORDS[key];
}

/** Resolve a possibly-relative bundled image path to an absolute URL.
 * Admin-repo paths (/src/assets/…) are NOT servable on this origin and
 * are dropped — the product's own bundled image is used instead. */
function absImageUrl(img: string | undefined): string | undefined {
  if (!img) return undefined;
  const v = img.trim();
  if (!v || v.startsWith('/src/assets/')) return undefined;
  if (/^https?:\/\//.test(v)) return v;
  try {
    return new URL(v, `${SHOP_ORIGIN}/`).href;
  } catch {
    return undefined;
  }
}

function orgGraph(): Record<string, unknown> {
  const org: Record<string, unknown> = {
    '@type': 'Organization',
    name: STORE_NAME,
    url: `${SHOP_ORIGIN}/`,
    logo: `${SHOP_ORIGIN}/assets/aistudio/nylilifeicon_for_light_b_6da83587.svg`,
  };
  if (SEO_SOCIAL_LINKS.length > 0) org.sameAs = SEO_SOCIAL_LINKS;
  return org;
}

function siteGraph(): unknown {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      orgGraph(),
      { '@type': 'WebSite', name: STORE_NAME, url: `${SHOP_ORIGIN}/`, inLanguage: 'bn' },
    ],
  };
}

function productJsonLd(product: Product, description: string): unknown {
  const image = absImageUrl(product.colors[0]?.image ?? product.image);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      orgGraph(),
      {
        '@type': 'Product',
        name: product.name,
        ...(image ? { image: [image] } : {}),
        description,
        brand: { '@type': 'Brand', name: STORE_NAME },
        offers: {
          '@type': 'Offer',
          url: `${SHOP_ORIGIN}/#/product/${product.slug}`,
          priceCurrency: 'BDT',
          price: product.price,
          availability: 'https://schema.org/InStock',
          itemCondition: 'https://schema.org/NewCondition',
          description: 'Cash on Delivery available across Bangladesh.',
        },
      },
    ],
  };
}

function homeSeo(heroImage?: string): PageSeo {
  const rec = record('COLLECTION:home');
  const base = { ...HOME_STATIC, ogImage: absImageUrl(heroImage), jsonLd: siteGraph() };
  if (rec?.hasCustomSeo) {
    return {
      ...base,
      title: rec.metaTitle || base.title,
      description: rec.metaDescription || base.description,
      keywords: rec.keywords || undefined,
      robots: rec.robots || base.robots,
      ogTitle: rec.ogTitle || base.ogTitle,
      ogDescription: rec.ogDescription || base.ogDescription,
      ogType: rec.ogType || base.ogType,
    };
  }
  return base;
}

function shopSeo(category?: string, audience?: string, firstImage?: string, heroImage?: string): PageSeo {
  const base: PageSeo = {
    title: 'Shop All — Neyli Life',
    description:
      'Browse the complete Neyli Life catalog — combed cotton tees, linen shirts, polos, chinos and panjabis. Cash on Delivery across Bangladesh.',
    robots: 'index, follow',
    ogTitle: 'Shop All — Neyli Life',
    ogDescription:
      'Browse the complete Neyli Life catalog — combed cotton tees, linen shirts, polos, chinos and panjabis. Cash on Delivery.',
    ogType: 'website',
    ogImage: absImageUrl(firstImage ?? heroImage),
    jsonLd: siteGraph(),
  };
  if (category) {
    const rec = record(`CATEGORY:${category}`);
    return {
      ...base,
      title: rec?.metaTitle || `${category} Collection — ${STORE_NAME}`,
      description:
        rec?.metaDescription ||
        `Shop ${category} pieces from ${STORE_NAME} — refined fabrics, honest prices, cash on delivery across Bangladesh.`,
      keywords: rec?.keywords || undefined,
      robots: rec?.robots || base.robots,
      ogTitle: rec?.ogTitle || `${category} Collection — ${STORE_NAME}`,
      ogDescription: rec?.ogDescription || base.description,
      ogType: rec?.ogType || 'website',
    };
  }
  if (audience) {
    const label = AUDIENCE_LABELS[audience] ?? audience;
    return {
      ...base,
      title: `${label} — ${STORE_NAME}`,
      description: `Shop ${label} clothing at ${STORE_NAME} — combed cotton tees, linen shirts, polos, chinos and panjabis. Cash on Delivery.`,
      ogTitle: `${label} — ${STORE_NAME}`,
      ogDescription: base.description,
    };
  }
  const rec = record('COLLECTION:shop');
  if (rec?.hasCustomSeo) {
    return {
      ...base,
      title: rec.metaTitle || base.title,
      description: rec.metaDescription || base.description,
      keywords: rec.keywords || undefined,
      robots: rec.robots || base.robots,
      ogTitle: rec.ogTitle || base.ogTitle,
      ogDescription: rec.ogDescription || base.ogDescription,
      ogType: rec.ogType || base.ogType,
    };
  }
  return base;
}

function productSeo(product: Product): PageSeo {
  const rec = record(`PRODUCT:${product.slug}`);
  const fallbackDesc = [product.fabric, product.detail].filter(Boolean).join('. ').slice(0, 160)
    || `${product.name} — ${STORE_NAME}`;
  const description = rec?.metaDescription || fallbackDesc;
  const base: PageSeo = {
    title: rec?.metaTitle || `${product.name} — ${STORE_NAME}`,
    description,
    keywords: rec?.keywords || undefined,
    robots: product.demo ? 'noindex, nofollow' : rec?.robots || 'index, follow',
    ogTitle: rec?.ogTitle || `${product.name} — ${STORE_NAME}`,
    ogDescription: rec?.ogDescription || description,
    ogType: 'product',
    ogImage: absImageUrl(product.colors[0]?.image ?? product.image),
    // Demo fillers are never indexed and never get structured data.
    jsonLd: product.demo ? null : productJsonLd(product, description),
  };
  return base;
}

function checkoutSeo(): PageSeo {
  return {
    title: `Checkout — ${STORE_NAME}`,
    description: 'Complete your Neyli Life order — cash on delivery across Bangladesh.',
    robots: 'noindex, nofollow',
    ogTitle: `Checkout — ${STORE_NAME}`,
    ogDescription: 'Complete your Neyli Life order — cash on delivery.',
    ogType: 'website',
    jsonLd: null,
  };
}

// Track order shows one customer's private order — never indexed.
function trackOrderSeo(): PageSeo {
  return {
    title: `Track Order — ${STORE_NAME}`,
    description: 'Check your Neyli Life order status with your order code and mobile number.',
    robots: 'noindex, nofollow',
    ogTitle: `Track Order — ${STORE_NAME}`,
    ogDescription: 'Check your Neyli Life order status with your order code and mobile number.',
    ogType: 'website',
    jsonLd: null,
  };
}

const POLICY_TITLES: Record<string, string> = {
  shipping: 'Shipping Policy',
  returns: 'Return & Refund Policy',
  privacy: 'Privacy & Data Protection Policy',
  contact: 'Contact Us',
};

function policySeo(slug: string): PageSeo {
  const label = POLICY_TITLES[slug] ?? 'Policy';
  const description = `${label} — ${STORE_NAME}, Dhaka. Cash on delivery across Bangladesh.`;
  return {
    title: `${label} — ${STORE_NAME}`,
    description,
    robots: 'index, follow',
    ogTitle: `${label} — ${STORE_NAME}`,
    ogDescription: description,
    ogType: 'website',
    jsonLd: siteGraph(),
  };
}

/** SEO for the current route. `product` is the resolved product for a
 * product route (undefined when the slug matches nothing); `visible`
 * is the visible product list (used for a category's first image);
 * `heroImage` is the resolved hero image URL (settings or demo banner). */
export function seoForRoute(
  route: SeoRoute,
  product?: Product,
  visible?: Product[],
  heroImage?: string,
): PageSeo {
  if (route.view === 'home') return homeSeo(heroImage);
  if (route.view === 'shop') {
    const firstImage = route.category
      ? visible?.find((p) => p.category === route.category)?.colors[0]?.image
      : undefined;
    // A group page (#/shop/group/<key>) is a real collection, not "Shop
    // All" — give it its own title from the group key (P1-3).
    if (route.group && !route.category && !route.audience) {
      const groupLabel =
        route.group === 'new'
          ? 'New Arrivals'
          : route.group === 'featured'
            ? 'Featured'
            : route.group === 'topwear'
              ? 'Topwear'
              : route.group === 'bottomwear'
                ? 'Bottomwear'
                : route.group === 'traditional'
                  ? 'Traditional'
                  : route.group;
      return {
        ...shopSeo(undefined, undefined, undefined, heroImage),
        title: `${groupLabel} — ${STORE_NAME}`,
        description: `Shop ${groupLabel} pieces from ${STORE_NAME} — refined fabrics, honest prices, cash on delivery across Bangladesh.`,
        ogTitle: `${groupLabel} — ${STORE_NAME}`,
      };
    }
    return shopSeo(route.category, route.audience, firstImage, heroImage);
  }
  if (route.view === 'product') {
    if (!product) {
      return {
        title: `Product Not Found — ${STORE_NAME}`,
        description: 'This product is no longer available at Neyli Life.',
        robots: 'noindex, nofollow',
        ogTitle: `Product Not Found — ${STORE_NAME}`,
        ogDescription: 'This product is no longer available at Neyli Life.',
        ogType: 'website',
        jsonLd: null,
      };
    }
    return productSeo(product);
  }
  if (route.view === 'track-order') return trackOrderSeo();
  if (route.view === 'policy') return policySeo(route.slug);
  return checkoutSeo();
}

function setMeta(attr: 'name' | 'property', key: string, content: string | undefined) {
  if (content === undefined) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(href: string) {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function setJsonLd(data: unknown | null) {
  const existing = document.getElementById('neyli-jsonld');
  if (data === null) {
    existing?.remove();
    return;
  }
  let el = existing as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.type = 'application/ld+json';
    el.id = 'neyli-jsonld';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data, null, 2);
}

/** Apply a page's SEO to the document (title, meta, canonical, JSON-LD).
 * All hash routes share one document URL, so canonical / og:url are
 * always the shop root. */
export function applyPageSeo(seo: PageSeo): void {
  document.title = seo.title;
  setMeta('name', 'description', seo.description);
  if (seo.keywords !== undefined) {
    setMeta('name', 'keywords', seo.keywords);
  } else {
    document.head.querySelector('meta[name="keywords"]')?.remove();
  }
  setMeta('name', 'robots', seo.robots);
  setCanonical(`${SHOP_ORIGIN}/`);
  setMeta('property', 'og:title', seo.ogTitle);
  setMeta('property', 'og:description', seo.ogDescription);
  setMeta('property', 'og:type', seo.ogType);
  setMeta('property', 'og:url', `${SHOP_ORIGIN}/`);
  setMeta('property', 'og:site_name', STORE_NAME);
  if (seo.ogImage !== undefined) {
    setMeta('property', 'og:image', seo.ogImage);
    setMeta('name', 'twitter:image', seo.ogImage);
  } else {
    document.head.querySelector('meta[property="og:image"]')?.remove();
    document.head.querySelector('meta[name="twitter:image"]')?.remove();
  }
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', seo.ogTitle);
  setMeta('name', 'twitter:description', seo.ogDescription);
  setJsonLd(seo.jsonLd);
}
