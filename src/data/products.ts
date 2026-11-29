import teeCharcoal from '../assets/images/tee_charcoal_front_1794730823613.jpg';
import teeCream from '../assets/images/tee_cream_front_1794730823980.jpg';
import teeOlive from '../assets/images/tee_olive_front_1794730824275.jpg';
import teeEspresso from '../assets/images/tee_espresso_front_1794730824704.jpg';
import teeDetail from '../assets/images/tee_detail_fabric_1794730825626.jpg';
import linenSand from '../assets/images/linen_overshirt_sand_1794730825610.jpg';
import merinoPolo from '../assets/images/merino_knit_polo_1794730825788.jpg';
import trouserObsidian from '../assets/images/pleated_trouser_obsidian_1794730825898.jpg';
import leatherBag from '../assets/images/leather_crossbody_bag_1794730826532.jpg';

export interface ProductColor {
  name: string;
  nameBn: string;
  image: string;
}

export interface Product {
  id: number;
  slug: string;
  name: string;
  nameBn: string;
  category: string;
  categoryBn: string;
  price: number;
  fabric: string;
  fabricBn: string;
  detail: string;
  detailBn: string;
  image: string;
  gallery: string[];
  colors: ProductColor[];
  sizes: string[];
}

export const WHATSAPP_NUMBER = '8801840385567';
export const PHONE_DISPLAY = '01840-385567';
export const EMAIL = 'neylilife@gmail.com';
export const FACEBOOK_URL = 'https://www.facebook.com/neylilife';
export const MESSENGER_URL = 'https://m.me/neylilife';
export const DELIVERY_INSIDE = 80;
export const DELIVERY_OUTSIDE = 130;

export const PRODUCTS: Product[] = [
  {
    id: 1,
    slug: 'heavyweight-supima-cotton-tee',
    name: 'Heavyweight Supima Cotton Tee',
    nameBn: 'হেভিওয়েট সুপিমা কটন টি',
    category: 'Essential Knitwear',
    categoryBn: 'এসেনশিয়াল নিটওয়্যার',
    price: 1650,
    fabric: '100% Supima Cotton · 280 GSM',
    fabricBn: '১০০% সুপিমা কটন · ২৮০ জিএসএম',
    detail:
      'Custom-milled 280 GSM jersey with a structured ribbed collar, dropped shoulder profile, and enzyme-washed matte finish.',
    detailBn:
      '২৮০ জিএসএম কাস্টম জার্সি — মজবুত রিবড কলার, ড্রপড শোল্ডার আর এনজাইম-ওয়াশড ম্যাট ফিনিশ।',
    image: teeCharcoal,
    gallery: [teeCharcoal, teeCream, teeOlive, teeEspresso, teeDetail],
    colors: [
      { name: 'Charcoal Black', nameBn: 'চারকোল ব্ল্যাক', image: teeCharcoal },
      { name: 'Warm Cream', nameBn: 'ওয়ার্ম ক্রিম', image: teeCream },
      { name: 'Olive Ash', nameBn: 'অলিভ অ্যাশ', image: teeOlive },
      { name: 'Espresso Brown', nameBn: 'এসপ্রেসো ব্রাউন', image: teeEspresso },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 2,
    slug: 'tailored-relaxed-linen-overshirt',
    name: 'Tailored Relaxed Linen Overshirt',
    nameBn: 'টেইলরড রিলাক্সড লিনেন ওভারশার্ট',
    category: 'Outerwear',
    categoryBn: 'আউটারওয়্যার',
    price: 3450,
    fabric: '100% European Linen',
    fabricBn: '১০০% ইউরোপিয়ান লিনেন',
    detail:
      'Breathable mid-weight woven linen cut in a clean boxy silhouette with genuine dark horn buttons and a single chest patch pocket.',
    detailBn:
      'শ্বাস নেওয়া যায় এমন মিড-ওয়েট লিনেন — পরিষ্কার বক্সি সিলুয়েট, আসল ডার্ক হর্ন বোতাম আর একটিমাত্র বুকের পকেট।',
    image: linenSand,
    gallery: [linenSand],
    colors: [{ name: 'Warm Sand', nameBn: 'ওয়ার্ম স্যান্ড', image: linenSand }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 3,
    slug: 'structured-merino-knit-polo',
    name: 'Structured Merino Knit Polo',
    nameBn: 'স্ট্রাকচার্ড মেরিনো নিট পোলো',
    category: 'Knitwear',
    categoryBn: 'নিটওয়্যার',
    price: 2950,
    fabric: '100% Merino Wool',
    fabricBn: '১০০% মেরিনো উল',
    detail:
      'Fine 12-gauge knit construction with a buttonless open placket, ribbed cuffs, and breathable drape suited for year-round layering.',
    detailBn:
      'ফাইন ১২-গেজ নিট — বোতাম ছাড়া খোলা প্ল্যাকেট, রিবড কাফ আর সারা বছর পরার মতো হালকা ড্রেপ।',
    image: merinoPolo,
    gallery: [merinoPolo],
    colors: [{ name: 'Onyx Black', nameBn: 'অনিক্স ব্ল্যাক', image: merinoPolo }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 4,
    slug: 'pleated-wide-leg-trouser',
    name: 'Pleated Wide-Leg Trouser',
    nameBn: 'প্লিটেড ওয়াইড-লেগ ট্রাউজার',
    category: 'Tailored Trousers',
    categoryBn: 'টেইলরড ট্রাউজার',
    price: 3850,
    fabric: '70% Wool / 30% Tencel',
    fabricBn: '৭০% উল / ৩০% টেনসেল',
    detail:
      'Double-pleated front silhouette with extended tab waist closure, deep side pockets, and a clean full-length tailored fall.',
    detailBn:
      'ডাবল-প্লিটেড ফ্রন্ট, এক্সটেন্ডেড ট্যাব কোমর, গভীর সাইড পকেট আর পরিষ্কার ফুল-লেংথ টেইলরড ফল।',
    image: trouserObsidian,
    gallery: [trouserObsidian],
    colors: [{ name: 'Obsidian', nameBn: 'অবসিডিয়ান', image: trouserObsidian }],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 5,
    slug: 'minimalist-leather-crossbody',
    name: 'Minimalist Leather Crossbody',
    nameBn: 'মিনিমালিস্ট লেদার ক্রসবডি',
    category: 'Leather Goods',
    categoryBn: 'লেদার গুডস',
    price: 4950,
    fabric: 'Full-Grain Leather',
    fabricBn: 'ফুল-গ্রেইন লেদার',
    detail:
      'Structured architectural silhouette lined in suede cotton twill with brushed gunmetal clasp and adjustable shoulder strap.',
    detailBn:
      'স্ট্রাকচার্ড আর্কিটেকচারাল সিলুয়েট — ভেতরে সুয়েড কটন টুইল লাইনিং, ব্রাশড গানমেটাল ক্ল্যাসপ আর অ্যাডজাস্টেবল কাঁধের স্ট্র্যাপ।',
    image: leatherBag,
    gallery: [leatherBag],
    colors: [{ name: 'Matte Black', nameBn: 'ম্যাট ব্ল্যাক', image: leatherBag }],
    sizes: ['One Size'],
  },
];

export const CATEGORIES = [...new Set(PRODUCTS.map((p) => p.category))];

export function formatTaka(n: number): string {
  return '৳' + n.toLocaleString('en-IN');
}

export function productBySlug(slug: string): Product | undefined {
  return PRODUCTS.find((p) => p.slug === slug);
}
