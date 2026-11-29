import cottonTeeWhite from '../assets/images/cotton_tee_white.jpg';
import linenShirtSky from '../assets/images/linen_shirt_sky.jpg';
import poloNavy from '../assets/images/polo_navy.jpg';
import chinosKhaki from '../assets/images/chinos_khaki.jpg';
import panjabiCream from '../assets/images/panjabi_cream.jpg';
import { DEMO_PRODUCTS } from './demoProducts';
import type { SiteSettings } from '../siteSettings';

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
  /** Demo filler (src/data/demoProducts.ts) — fills the home page and
      shop grid so the site looks full. NEVER real stock: its cart/order
      buttons are inert (demo guard in App.tsx addToCart / buyNow) and
      checkout can never resolve a demo slug in the admin. The word
      "demo" never appears on the storefront. */
  demo?: boolean;
  /** Demo catalogue id, e.g. "demo-tee-white" — also the slug. */
  demoId?: string;
  fabric: string;
  fabricBn: string;
  detail: string;
  detailBn: string;
  image: string;
  gallery: string[];
  colors: ProductColor[];
  sizes: string[];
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

export function formatTaka(n: number): string {
  return '৳' + n.toLocaleString('en-IN');
}

export function productBySlug(slug: string): Product | undefined {
  return [...PRODUCTS, ...DEMO_PRODUCTS].find((p) => p.slug === slug);
}

/** The products the storefront shows: the 5 real products PLUS the demo
    fillers, filtered by the admin settings — demos show only while
    site.showDemo is true, and any demoId in site.hiddenDemoIds is
    hidden. Real products are never filtered. This merged list is what
    Home, Shop, productBySlug (via App) and related-products use. */
export function visibleProducts(site: SiteSettings): Product[] {
  if (!site.showDemo) return PRODUCTS;
  const hidden = new Set(site.hiddenDemoIds);
  return [...PRODUCTS, ...DEMO_PRODUCTS.filter((p) => p.demoId && !hidden.has(p.demoId))];
}
