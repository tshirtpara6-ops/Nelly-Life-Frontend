import cottonTeeWhite from '../assets/images/cotton_tee_white.jpg';
import linenShirtSky from '../assets/images/linen_shirt_sky.jpg';
import poloNavy from '../assets/images/polo_navy.jpg';
import chinosKhaki from '../assets/images/chinos_khaki.jpg';
import panjabiCream from '../assets/images/panjabi_cream.jpg';
import { DEMO_PRODUCTS } from './demoProducts';
import type { SiteSettings } from '../siteSettings';
import type { LiveCatalogue } from '../liveProducts';

export interface ProductColor {
  name: string;
  nameBn: string;
  image: string;
}

export type Audience =
  | 'men'
  | 'women'
  | 'teens'
  | 'teens-boys'
  | 'teens-girls'
  | 'kids'
  | 'kids-boys'
  | 'kids-girls';

export interface Product {
  id: number;
  slug: string;
  name: string;
  nameBn: string;
  category: string;
  categoryBn: string;
  price: number;
  /** Real compare-at price ONLY — none of the 5 products has one today,
      so no discount badge / Save tag / % off is ever shown. Never invent. */
  compareAt?: number;
  /** Section group (gateway mega-menu): topwear / bottomwear / traditional. */
  group: string;
  /* Audience taxonomy (gateway mega-menu, Jaber 2026-11-29): which
     top-level nav audience this product belongs to. Teens is SEPARATE
     from Kids, never nested inside it. NO product carries an audience
     yet — an audience filter with no products shows an honest empty
     state, never invented products. */
  audience?: Audience;
  /** New arrival — tee + linen shirt carry the gateway's 'new' badge. */
  isNew?: boolean;
  /** Featured — the Tee, Linen Shirt and Polo carry this today; the home
      hero uses the first featured real product, falling back to the
      section's first real product when none is flagged. */
  featured?: boolean;
  /** Per-product free delivery (Jaber, 2026-12-02): this product alone
      ships free when the master switch is ON — even below the threshold.
      Set per product in admin (form toggle or bulk); the admin API sends
      it, liveProducts.ts carries it here. Absent = not free. */
  freeDelivery?: boolean;
  /** Demo product (Jaber, 2026-11-30): ALL currently existing content
      is demo — the 5 built-in products AND the demo fillers
      (src/data/demoProducts.ts). A product Jaber adds via admin is
      NEVER demo (admin isDemo flag, liveProducts.ts). Demo products
      are orderable ONLY while Developer Mode is ON; in live mode
      (OFF) their cart/order buttons are inert (demo guard in App.tsx
      addToCart / buyNow) and checkout refuses them (checkoutApi.ts).
      The word "demo" never appears on the storefront. */
  demo?: boolean;
  /** Demo catalogue id — the slug (e.g. "premium-combed-cotton-tee"). */
  demoId?: string;
  fabric: string;
  fabricBn: string;
  detail: string;
  detailBn: string;
  image: string;
  gallery: string[];
  colors: ProductColor[];
  sizes: string[];
  /**
   * Per-colour sizes, as the admin actually stocks them (রূপ, 2026-12-02):
   * colour name -> the sizes that colour comes in. Only present for live
   * admin products; built-ins carry the flat `sizes` list only.
   */
  variantSizes?: Record<string, string[]>;
  /**
   * Per-combination stock, as the admin actually sends it: colour name ->
   * size -> units in stock. A size with stock 0 is out for that colour;
   * a size with NO entry here has unknown stock and is treated as
   * available (today's behaviour). Never invented — only admin numbers.
   */
  variantStock?: Record<string, Record<string, number>>;
  /**
   * Real review data ONLY (রূপ, 2026-12-02): the rating row renders only
   * when both exist. No reviews exist today, so nothing renders — no
   * invented stars, ever.
   */
  rating?: number;
  reviewCount?: number;
}

export const PRODUCTS: Product[] = [
  {
    id: 1,
    slug: 'premium-combed-cotton-tee',
    name: 'Premium Combed Cotton Tee',
    nameBn: 'প্রিমিয়াম কম্বড কটন টি',
    category: 'Essential Tee',
    categoryBn: 'এসেনশিয়াল টি',
    price: 1250,
    group: 'topwear',
    isNew: true,
    featured: true,
    demo: true,
    demoId: 'premium-combed-cotton-tee',
    fabric: '100% Combed Cotton · 180 GSM',
    fabricBn: '১০০% কম্বড কটন · ১৮০ জিএসএম',
    detail:
      'Soft, breathable everyday tee in smooth combed cotton with a clean ribbed collar and a comfortable regular fit — made for Dhaka heat.',
    detailBn:
      'নরম, শ্বাস নেওয়া যায় এমন প্রতিদিনের টি — মসৃণ কম্বড কটন, পরিষ্কার রিবড কলার আর আরামদায়ক রেগুলার ফিট। ঢাকার গরমের জন্য বানানো।',
    image: cottonTeeWhite,
    gallery: [cottonTeeWhite],
    colors: [{ name: 'Classic White', nameBn: 'ক্লাসিক হোয়াইট', image: cottonTeeWhite }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 2,
    slug: 'breathable-linen-casual-shirt',
    name: 'Breathable Linen Casual Shirt',
    nameBn: 'শ্বাস নেওয়া লিনেন ক্যাজুয়াল শার্ট',
    category: 'Casual Shirts',
    categoryBn: 'ক্যাজুয়াল শার্ট',
    price: 1850,
    group: 'topwear',
    isNew: true,
    featured: true,
    demo: true,
    demoId: 'breathable-linen-casual-shirt',
    fabric: '100% Linen',
    fabricBn: '১০০% লিনেন',
    detail:
      'Airy pure linen shirt with a button-down collar and a relaxed fit that stays cool and fresh all day, even in humid weather.',
    detailBn:
      'হালকা খাঁটি লিনেন শার্ট — বাটন-ডাউন কলার আর রিলাক্সড ফিট, ভ্যাপসা গরমেও সারাদিন ঠান্ডা আর সতেজ লাগবে।',
    image: linenShirtSky,
    gallery: [linenShirtSky],
    colors: [{ name: 'Sky Blue', nameBn: 'আকাশি নীল', image: linenShirtSky }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 3,
    slug: 'classic-pique-cotton-polo',
    name: 'Classic Pique Cotton Polo',
    nameBn: 'ক্লাসিক পিকে কটন পোলো',
    category: 'Knitwear',
    categoryBn: 'নিটওয়্যার',
    price: 1450,
    group: 'topwear',
    featured: true,
    demo: true,
    demoId: 'classic-pique-cotton-polo',
    fabric: '100% Pique Cotton · 220 GSM',
    fabricBn: '১০০% পিকে কটন · ২২০ জিএসএম',
    detail:
      'Smart everyday polo in breathable pique cotton with a neat collar, two-button placket and ribbed cuffs — office, outing or adda, it fits everywhere.',
    detailBn:
      'শ্বাস নেওয়া যায় এমন পিকে কটনে স্মার্ট প্রতিদিনের পোলো — পরিষ্কার কলার, দুই বোতামের প্ল্যাকেট আর রিবড কাফ। অফিস, ঘোরাঘুরি বা আড্ডা — সব জায়গায় মানাবে।',
    image: poloNavy,
    gallery: [poloNavy],
    colors: [{ name: 'Deep Navy', nameBn: 'গাঢ় নেভি', image: poloNavy }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 4,
    slug: 'comfort-stretch-chinos',
    name: 'Comfort Stretch Chinos',
    nameBn: 'কমফোর্ট স্ট্রেচ চিনোস',
    category: 'Trousers',
    categoryBn: 'ট্রাউজার',
    price: 1950,
    group: 'bottomwear',
    demo: true,
    demoId: 'comfort-stretch-chinos',
    fabric: '97% Cotton / 3% Spandex',
    fabricBn: '৯৭% কটন / ৩% স্প্যানডেক্স',
    detail:
      'Everyday chinos in soft stretch cotton twill with a clean flat front, deep pockets and a tapered leg — comfortable from morning to night.',
    detailBn:
      'নরম স্ট্রেচ কটন টুইলে প্রতিদিনের চিনোস — পরিষ্কার ফ্ল্যাট ফ্রন্ট, গভীর পকেট আর টেপারড লেগ। সকাল থেকে রাত পর্যন্ত আরামদায়ক।',
    image: chinosKhaki,
    gallery: [chinosKhaki],
    colors: [{ name: 'Khaki', nameBn: 'খাকি', image: chinosKhaki }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 5,
    slug: 'classic-cotton-panjabi',
    name: 'Classic Cotton Panjabi',
    nameBn: 'ক্লাসিক কটন পাঞ্জাবি',
    category: 'Panjabi',
    categoryBn: 'পাঞ্জাবি',
    price: 2450,
    group: 'traditional',
    demo: true,
    demoId: 'classic-cotton-panjabi',
    fabric: '100% Cotton',
    fabricBn: '১০০% কটন',
    detail:
      'Elegant everyday panjabi in soft breathable cotton with a mandarin collar, front button placket and side slits — for Jummah, Eid and family occasions.',
    detailBn:
      'নরম, শ্বাস নেওয়া যায় এমন কটনে মার্জিত প্রতিদিনের পাঞ্জাবি — ম্যান্ডারিন কলার, সামনের বোতামের প্ল্যাকেট আর সাইড স্লিট। জুম্মা, ঈদ আর পারিবারিক অনুষ্ঠানের জন্য।',
    image: panjabiCream,
    gallery: [panjabiCream],
    colors: [{ name: 'Cream', nameBn: 'ক্রিম', image: panjabiCream }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
];

export const CATEGORIES = [...new Set(PRODUCTS.map((p) => p.category))];

/**
 * True-colour swatch for a colour NAME. Neither the built-in data nor
 * the admin API carries a hex value — only names — so this is a curated
 * map: exact matches for the shop's own colours first (Deep Navy is
 * the brand pine #0B2A4A; Classic White is pure white, Sky Blue the
 * pale blue of the linen shirt, Khaki and Cream matched to the photos),
 * then keyword matches for common admin colours ("navy" before "blue",
 * "sky blue" before "blue"). Returns undefined for an unknown name —
 * the selector then falls back to the colour's own photo as the swatch
 * background (always the true colour, never a guessed one).
 */
export function colorHex(name: string): string | undefined {
  const n = name.trim().toLowerCase();
  const exact: Record<string, string> = {
    'classic white': '#ffffff',
    'sky blue': '#8fbcd4',
    'deep navy': '#0b2a4a',
    khaki: '#c3b091',
    cream: '#f3ead3',
  };
  if (exact[n]) return exact[n];
  const keywords: Array<[RegExp, string]> = [
    [/sky|aqua|light blue/, '#8fbcd4'],
    [/navy|midnight/, '#0b2a4a'],
    [/royal|bright blue/, '#0c63e5'],
    [/blue/, '#2563eb'],
    [/maroon|wine/, '#7f1d2d'],
    [/red/, '#dc2626'],
    [/pink/, '#f9a8d4'],
    [/purple|lavender|violet/, '#7c3aed'],
    [/teal/, '#0d9488'],
    [/green/, '#15803d'],
    [/olive/, '#6b7c3f'],
    [/yellow|mustard/, '#facc15'],
    [/orange/, '#f97316'],
    [/gold/, '#d4af37'],
    [/brown|chocolate|coffee/, '#8b5e3c'],
    [/beige/, '#e7dcc3'],
    [/cream|off white|ivory/, '#f3ead3'],
    [/white/, '#ffffff'],
    [/grey|gray|ash/, '#9aa0a6'],
    [/black|charcoal/, '#1d1f24'],
  ];
  for (const [re, hex] of keywords) {
    if (re.test(n)) return hex;
  }
  return undefined;
}

export function formatTaka(n: number): string {
  return '৳' + n.toLocaleString('en-IN');
}

export function productBySlug(slug: string): Product | undefined {
  return [...PRODUCTS, ...DEMO_PRODUCTS].find((p) => p.slug === slug);
}

/** Categories present in a product list, in first-appearance order —
    so a category Jaber adds in admin (with a live product in it)
    appears in the Home category links and the Shop filters without a
    rebuild. Built-in-only fallback is CATEGORIES below. */
export function categoriesOf(products: Product[]): string[] {
  return [...new Set(products.map((p) => p.category))];
}

/** Bengali name for a category, looked up from the first product that
    carries it (P2-8: categoryBn exists in the data but was never
    rendered). Falls back to the English category when no product in
    the list carries a Bengali name for it. */
export function categoryBnFor(products: Product[], category: string): string {
  return products.find((p) => p.category === category)?.categoryBn || category;
}

/**
 * Merge the live admin catalogue over the built-in products.
 * - A built-in slug also present in admin keeps its built-in Bengali
 *   text / colours / sizes / gallery (the admin API carries no Bengali
 *   text) but takes the admin's effective price, compare-at, featured
 *   and isNew flags — admin is the price truth.
 * - An admin slug NOT built-in is appended as a full live product
 *   (real unless the admin flags it isDemo — liveProducts.ts), in API
 *   order (featured first, then newest).
 * - A built-in slug also present in admin takes the admin's isDemo
 *   flag when the admin sends one (boolean): admin is the truth for
 *   that slug — a built-in flagged isDemo:false in admin becomes real.
 *   When the admin sends no isDemo, the built-in flag is kept.
 * - Dedupe is by lower-cased slug. Built-in products are NEVER removed
 *   by this merge: if admin unpublishes/deletes one, it stays visible
 *   from the built-in list until someone removes it from the code —
 *   deliberate, so a bad/empty admin response can never blank the shop.
 */
export function mergeLiveProducts(base: Product[], live?: LiveCatalogue | null): Product[] {
  if (!live) return base;
  const merged = base.map((p) => {
    const sync = live.priceSync[p.slug.toLowerCase()];
    if (!sync) return p;
    // Admin isDemo (when sent as a boolean) overrides the built-in
    // demo flag for this slug; otherwise the built-in flag stands.
    const demo = typeof sync.isDemo === 'boolean' ? sync.isDemo : !!p.demo;
    // Identity preservation: when the admin values are identical to
    // the built-in ones, return the SAME object — otherwise every
    // background fetch landing would change the product reference and
    // reset a customer's colour/size/qty selection on the product
    // page (ProductDetail resets on [product] change).
    if (
      sync.price === p.price &&
      sync.compareAt === p.compareAt &&
      sync.featured === !!p.featured &&
      sync.isNew === !!p.isNew &&
      demo === !!p.demo &&
      (sync.freeDelivery === true) === !!p.freeDelivery
    ) {
      return p;
    }
    return {
      ...p,
      price: sync.price,
      compareAt: sync.compareAt,
      featured: sync.featured,
      isNew: sync.isNew,
      demo,
      ...(sync.freeDelivery === true ? { freeDelivery: true } : {}),
    };
  });
  const known = new Set(merged.map((p) => p.slug.toLowerCase()));
  const fresh = live.fresh.filter((p) => !known.has(p.slug.toLowerCase()));
  return [...merged, ...fresh];
}

/** The built-in products merged with the live admin catalogue — RAW
    merge, NO mode filtering. visibleProducts() is the mode-aware entry
    point every view resolves against; use this only when the unfiltered
    merge is really what is needed. */
export function realProducts(live?: LiveCatalogue | null): Product[] {
  return mergeLiveProducts(PRODUCTS, live);
}

/** Demo filler (2026-12-03, checkout bug fix): the 18 DEMO_PRODUCTS
    fill the home page and shop grid so the site looks full, but they
    have NO record in the admin — checkout can never resolve them, so
    ordering one used to die at checkout with "পণ্যটি এখনো প্রস্তুত
    নয়" while the customer had already picked colours and sizes. A
    filler must therefore never be orderable: it shows "শীঘ্রই আসছে"
    with no add-to-cart / buy path (ProductCard, ProductDetail, and
    the addToCart / buyNow guards in App.tsx), and any stale filler
    line in a saved cart is dropped on load. The 5 built-in demos are
    NOT fillers — the admin seeds them, so they keep ordering exactly
    like real products while Developer Mode is ON. */
const DEMO_FILLER_SLUGS: ReadonlySet<string> = new Set(DEMO_PRODUCTS.map((p) => p.slug));
export function isDemoFiller(p: Product): boolean {
  return p.demo === true && DEMO_FILLER_SLUGS.has(p.slug);
}
export function isDemoFillerSlug(slug: string): boolean {
  return DEMO_FILLER_SLUGS.has(slug);
}

/** The products the storefront shows — MODE-EXCLUSIVE (Jaber,
    2026-11-30). The merged list (built-ins + live admin products) is
    partitioned by the demo flag, and the demo fillers join the demo
    side:
    - Developer Mode ON → ONLY demos (the 5 built-ins + DEMO_PRODUCTS);
      real products are HIDDEN, not converted to demo.
    - Developer Mode OFF → ONLY real products (demo falsy); every demo
      is hidden everywhere.
    There is no per-item hide anymore. This merged list is what Home,
    Shop, productBySlug (via App) and related-products use. */
export function visibleProducts(site: SiteSettings, live?: LiveCatalogue | null): Product[] {
  const merged = mergeLiveProducts(PRODUCTS, live);
  const demos = [...merged.filter((p) => p.demo), ...DEMO_PRODUCTS];
  if (site.developerMode) return demos;
  return merged.filter((p) => !p.demo);
}
