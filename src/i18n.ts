export type Lang = 'bn' | 'en';

/* Gateway strings only. No WhatsApp, Messenger, cart, checkout or order
   text lives here on purpose: orders never go through WhatsApp — every
   action on the Cloudflare gateway sends the visitor to the full site,
   where the website's own checkout takes the order. */
export const STRINGS: Record<Lang, Record<string, string>> = {
  bn: {
    home: 'হোম',
    shop: 'শপ',
    contact: 'যোগাযোগ',
    viewCollection: 'কালেকশন দেখুন',
    trustCod: 'ক্যাশ অন ডেলিভারি',
    trustDelivery: 'ঢাকার ভেতরে দ্রুত ডেলিভারি',
    trustFabric: 'প্রিমিয়াম ফ্যাব্রিক',
    cod: 'ক্যাশ অন ডেলিভারি',
    featured: 'ফিচার্ড কালেকশন',
    featuredSub: 'আমাদের পাঁচটি সিগনেচার পিস — সবই স্টকে আছে',
    only5: 'মাত্র ৫টি সিগনেচার পণ্য',
    viewAll5: 'সব ৫টি পণ্য দেখুন',
    mainSite: 'মূল সাইটে শপ করুন',
    themeDark: 'ডার্ক মোড',
    themeLight: 'লাইট মোড',
  },
  en: {
    home: 'Home',
    shop: 'Shop',
    contact: 'Contact',
    viewCollection: 'View collection',
    trustCod: 'Cash on Delivery',
    trustDelivery: 'Fast delivery inside Dhaka',
    trustFabric: 'Premium fabric',
    cod: 'Cash on Delivery',
    featured: 'Featured Collection',
    featuredSub: 'Our five signature pieces — all in stock',
    only5: 'Only 5 signature products',
    viewAll5: 'View all 5 products',
    mainSite: 'Shop on the main site',
    themeDark: 'Dark mode',
    themeLight: 'Light mode',
  },
};
