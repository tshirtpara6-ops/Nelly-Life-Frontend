import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AtSign,
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  Facebook,
  Instagram,
  Mail,
  Menu,
  Minus,
  Moon,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Sun,
  Trash2,
  Truck,
  X,
  Youtube,
} from 'lucide-react';
import { STRINGS, type Lang } from './i18n';
import {
  categoriesOf,
  colorHex,
  formatTaka,
  PRODUCTS,
  realProducts,
  visibleProducts,
  type Audience,
  type Product,
  type ProductColor,
} from './data/products';
import { DEMO_HERO_BANNER } from './data/demoProducts';
import {
  deliveryFeeFor,
  GATEWAY_URL,
  RENDER_ORIGIN,
  useSiteSettings,
  type SiteSettings,
} from './siteSettings';
import { useTheme } from './useTheme';
import { applyPageSeo, seoForRoute } from './lib/seo';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { PolicyPage } from './pages/PolicyPage';
import {
  fetchConfirmation,
  placeOrder,
  resolveCartItems,
  type MissingItem,
  type PlacedOrder,
} from './checkoutApi';
import { useLiveProducts, type LiveCatalogue } from './liveProducts';

interface CartItem {
  slug: string;
  name: string;
  nameBn: string;
  color: string;
  colorBn: string;
  size: string;
  price: number;
  image: string;
  qty: number;
}

type Route =
  | { view: 'home' }
  | { view: 'shop'; category?: string; audience?: string }
  | { view: 'product'; slug: string }
  | { view: 'checkout' }
  | { view: 'track-order'; code?: string }
  | { view: 'policy'; slug: string };

// Gateway mega-menu links (fixed/src/App.tsx) — matched exactly:
//   category: `${VERCEL_URL}#/shop/category/${encodeURIComponent(p.category)}`
//   audience: `${VERCEL_URL}#/shop/audience/${aud}`  (aud = men/women/teens/kids)
// decodeURIComponent reverses the category encoding here.
// Track order also accepts a code: #/track-order?code=NL-1001 — the
// order-confirmation screen links straight into it, pre-filled.
function parseHash(): Route {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  if (parts[0] === 'shop') {
    if (parts[1] === 'category' && parts[2]) {
      try {
        return { view: 'shop', category: decodeURIComponent(parts[2]) };
      } catch {
        return { view: 'shop', category: parts[2] };
      }
    }
    if (parts[1] === 'audience' && parts[2]) {
      return { view: 'shop', audience: parts[2] };
    }
    return { view: 'shop' };
  }
  if (parts[0] === 'product' && parts[1]) return { view: 'product', slug: parts[1] };
  if (parts[0] === 'checkout') return { view: 'checkout' };
  if (parts[0] === 'track-order') {
    const code = new URLSearchParams(queryPart || '').get('code') || '';
    return { view: 'track-order', code: code || undefined };
  }
  if (parts[0] === 'policy' && parts[1]) return { view: 'policy', slug: parts[1] };
  return { view: 'home' };
}

function go(path: string) {
  window.location.hash = '#/' + path;
  window.scrollTo({ top: 0 });
}

/* Anchor sections (#how, #contact) must NEVER change the hash route.
   The shop uses hash routing (#/shop, #/product/…), so a plain
   href="#how" flips the route back to Home and the giant home hero
   mounts mid-scroll — that was the reported breakage ("a product
   takes half the screen, layout goes messy"). Scroll in place instead;
   the hash stays untouched, so nothing else re-renders or resizes. */
function scrollToSection(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Per-line quantity cap (P3-7): the static catalogue carries no live
// stock, so a sane per-order maximum keeps unfulfillable orders out of
// the admin. The server still enforces real stock at order time.
const MAX_QTY_PER_LINE = 10;

export default function App() {
  const [lang, setLang] = useState<Lang>('bn');
  const [route, setRoute] = useState<Route>(parseHash);
  const site = useSiteSettings();
  // Live admin catalogue (P2): admin-added products appear without a
  // rebuild. Starts as the cached catalogue (or empty) and refreshes
  // in the background; on any failure it stays empty and the shop
  // renders exactly as before from the built-in list.
  const live = useLiveProducts();
  const { dark, toggleTheme } = useTheme();
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('neyli-cart') || '[]');
      // Bug guard: a damaged or non-array value in localStorage must not
      // crash the page — fall back to an empty cart.
      if (!Array.isArray(raw)) return [];
      return raw.filter(
        (i): i is CartItem =>
          i !== null &&
          typeof i === 'object' &&
          typeof i.slug === 'string' &&
          typeof i.price === 'number' &&
          typeof i.qty === 'number' &&
          i.qty > 0,
      );
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  // Delivery zone persists across refreshes, next to the cart (P3-6):
  // an "outside Dhaka" choice used to reset to inside and change the
  // shown total on reload.
  const [delivery, setDelivery] = useState<'inside' | 'outside'>(() => {
    try {
      return localStorage.getItem('neyli-delivery') === 'outside' ? 'outside' : 'inside';
    } catch {
      return 'inside';
    }
  });
  const [added, setAdded] = useState('');
  const [demoNote, setDemoNote] = useState('');

  const t = STRINGS[lang];

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  /* Every route change starts at the top of the page. Plain href="#/shop"
     links never scrolled, so Shop opened at the footer (live check,
     2026-11-29) — the browser keeps the old scroll position. Anchor
     scrolls (scrollToSection) never change the hash, so this never
     fights them. */
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  useEffect(() => {
    localStorage.setItem('neyli-cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem('neyli-delivery', delivery);
    } catch {
      /* Private mode — the zone just resets next visit. */
    }
  }, [delivery]);

  const cartCount = cart.reduce((s, i) => s + i.qty, 0);
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  // Delivery fee comes from live admin Settings (fallback Dhaka ৳80 /
  // outside ৳130); free when the subtotal reaches the threshold.
  const deliveryFee = deliveryFeeFor(site, subtotal, delivery);
  const freeDelivery = subtotal > 0 && subtotal >= site.freeDeliveryMin;
  const total = subtotal + deliveryFee;

  // DEMO BUTTON RULE (Jaber, 2026-11-29): demo fillers show the same
  // cart/order buttons as real products, but pressing one does NOTHING —
  // no cart change, no drawer, no checkout, no network call, no order.
  // The guard sits at the TOP of both handlers, before any state change.
  // Demo press feedback (P2-20): demo fillers show the same buttons as
  // real products, but tapping one does nothing — now the customer sees
  // a brief "not available yet" note instead of silence. No "demo"
  // label anywhere the customer can see.
  const flagDemoNote = (p: Product) => {
    setDemoNote(p.slug);
    window.setTimeout(() => setDemoNote(''), 2500);
  };

  function addToCart(p: Product, color: ProductColor, size: string, qty = 1) {
    if (p.demo) {
      flagDemoNote(p);
      return;
    }
    const key = p.slug + '|' + color.name + '|' + size;
    setCart((prev) => {
      const found = prev.find((i) => i.slug + '|' + i.color + '|' + i.size === key);
      if (found) {
        return prev.map((i) =>
          i.slug + '|' + i.color + '|' + i.size === key
            ? { ...i, qty: Math.min(MAX_QTY_PER_LINE, i.qty + qty) }
            : i,
        );
      }
      return [
        ...prev,
        {
          slug: p.slug,
          name: p.name,
          nameBn: p.nameBn,
          color: color.name,
          colorBn: color.nameBn,
          size,
          price: p.price,
          image: p.image,
          qty: Math.min(MAX_QTY_PER_LINE, qty),
        },
      ];
    });
    setAdded(p.slug);
    setTimeout(() => setAdded(''), 1600);
    setCartOpen(true);
  }

  function buyNow(p: Product, color: ProductColor, size: string, qty = 1) {
    if (p.demo) {
      flagDemoNote(p);
      return;
    }
    addToCart(p, color, size, qty);
    setCartOpen(false);
    go('checkout');
  }

  function setQty(slug: string, color: string, size: string, qty: number) {
    setCart((prev) =>
      qty <= 0
        ? prev.filter((i) => !(i.slug === slug && i.color === color && i.size === size))
        : prev.map((i) =>
            i.slug === slug && i.color === color && i.size === size
              ? { ...i, qty: Math.min(MAX_QTY_PER_LINE, qty) }
              : i,
          ),
    );
  }

  // The merged list — real products (built-in + live admin) + visible
  // demo fillers — is what every view resolves against, so a hidden /
  // switched-off demo can never be opened, added, or ordered from any
  // route, and a live admin product opens like any built-in one.
  const visible = visibleProducts(site, live);
  const product = route.view === 'product' ? visible.find((p) => p.slug === route.slug) : undefined;
  const announcement =
    site.announcementEnabled && (lang === 'bn' ? site.announcementTextBn : site.announcementTextEn);

  /* SEO — per-route document meta (title, description, canonical,
     Open Graph, JSON-LD) from the admin SEO records baked in at build
     time (src/lib/seo.ts). Runs on every route change; the static
     index.html already carries the home meta for crawlers. */
  const heroImage = site.heroImageUrl || (site.showDemo ? DEMO_HERO_BANNER : undefined);
  useEffect(() => {
    applyPageSeo(seoForRoute(route, product, visible, heroImage));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, product, site]);

  return (
    <div lang={lang} className="min-h-screen bg-stone text-ink dark:bg-[#161a1d] dark:text-[#f0f2ed]">
      {announcement && (
        <p className="bg-[#161a1d] px-4 py-2 text-center text-xs font-semibold tracking-wide text-white dark:bg-black dark:text-[#f0f2ed]">
          {announcement}
        </p>
      )}
      <Header
        t={t}
        lang={lang}
        setLang={setLang}
        cartCount={cartCount}
        onCart={() => setCartOpen(true)}
        mobileNav={mobileNav}
        setMobileNav={setMobileNav}
        dark={dark}
        toggleTheme={toggleTheme}
        isCheckout={route.view === 'checkout'}
      />
      <main>
        {route.view === 'home' && (
          <Home
            t={t}
            lang={lang}
            site={site}
            live={live}
          />
        )}
        {route.view === 'shop' && (
          <Shop
            key={`${route.category ?? ''}|${route.audience ?? ''}`}
            t={t}
            lang={lang}
            onAdd={(p) => addToCart(p, p.colors[0], p.sizes[0])}
            added={added}
            demoNote={demoNote}
            site={site}
            live={live}
            initialCategory={route.category}
            initialAudience={route.audience}
          />
        )}
        {route.view === 'product' && product && (
          <ProductDetail t={t} lang={lang} product={product} onAdd={addToCart} onBuyNow={buyNow} site={site} live={live} demoNote={demoNote} />
        )}
        {route.view === 'product' && !product && (
          <div className="mx-auto max-w-3xl px-4 py-24 text-center">
            <p className="text-lg font-semibold">{t.notFound}</p>
            <p className="mt-2 text-muted dark:text-[#9aa0a6]">{t.notFoundSub}</p>
            <button
              onClick={() => go('shop')}
              className="mt-6 inline-flex min-h-12 items-center rounded-full bg-royal px-6 font-semibold text-white"
            >
              {t.backToShop}
            </button>
          </div>
        )}
        {route.view === 'track-order' && (
          <TrackOrderPage t={t} lang={lang} initialOrderCode={route.code ?? ''} />
        )}
        {route.view === 'policy' && (
          <PolicyPage slug={route.slug} t={t} lang={lang} site={site} />
        )}
        {route.view === 'checkout' && (
          <CheckoutView
            t={t}
            lang={lang}
            cart={cart}
            site={site}
            delivery={delivery}
            setDelivery={setDelivery}
            subtotal={subtotal}
            deliveryFee={deliveryFee}
            freeDelivery={freeDelivery}
            total={total}
            onOrderPlaced={() => setCart([])}
          />
        )}
        {route.view !== 'checkout' && (
          <>
            <HowToOrder t={t} lang={lang} />
            <ContactSection t={t} lang={lang} site={site} />
          </>
        )}
      </main>
      <Footer t={t} lang={lang} site={site} />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        t={t}
        lang={lang}
        cart={cart}
        setQty={setQty}
        subtotal={subtotal}
        delivery={delivery}
        setDelivery={setDelivery}
        deliveryFee={deliveryFee}
        freeDelivery={freeDelivery}
        total={total}
        site={site}
        onCheckout={() => {
          setCartOpen(false);
          go('checkout');
        }}
      />
    </div>
  );
}

/* ---------------- Header ---------------- */

function Header({
  t,
  lang,
  setLang,
  cartCount,
  onCart,
  mobileNav,
  setMobileNav,
  dark,
  toggleTheme,
  isCheckout,
}: {
  t: Record<string, string>;
  lang: Lang;
  setLang: (l: Lang) => void;
  cartCount: number;
  onCart: () => void;
  mobileNav: boolean;
  setMobileNav: (v: boolean) => void;
  dark: boolean;
  toggleTheme: () => void;
  // On the checkout route the How/Contact sections are not rendered, so
  // their nav links would do nothing (P2-25) — hide them there.
  isCheckout: boolean;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-stone/95 backdrop-blur dark:border-[#2e3237] dark:bg-[#1d1f24]/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <button
          className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-full hover:bg-stone-dark dark:hover:bg-[#26292e] sm:min-h-11 sm:min-w-11 lg:hidden"
          onClick={() => setMobileNav(!mobileNav)}
          aria-label="Menu"
        >
          {mobileNav ? <X size={20} /> : <Menu size={20} />}
        </button>
        {/* Logo + Home NEVER go back to the shop home — they go to the
            Gateway (nelly-life-gateway.pages.dev), the site's front door. */}
        {/* Real logo image on EVERY page (Jaber, 2026-11-29): the wordmark
            SVG, never font text — light wordmark in light mode, white
            wordmark in dark mode. One line always: the link never wraps
            and the image never shrinks, so "Neyli Life" stays whole on
            phones; the header controls shrink instead (see below). */}
        <a href={GATEWAY_URL} className="flex shrink-0 items-center whitespace-nowrap" onClick={() => setMobileNav(false)}>
          <img
            src={dark ? './assets/aistudio/nylilife_for_dark_footer.svg' : './assets/aistudio/nylilifebg_for_light_b_7d91a838.svg'}
            alt="Neyli Life"
            className="h-[18px] w-auto shrink-0 sm:h-7"
          />
        </a>
        <nav className="ml-6 hidden items-center gap-6 text-sm font-medium lg:flex">
          <a href={GATEWAY_URL} className="hover:text-royal dark:hover:text-[#0c96fe]">{t.home}</a>
          <a href="#/shop" className="hover:text-royal dark:hover:text-[#0c96fe]">{t.shop}</a>
          {!isCheckout && (
            <>
              <a href="#how" onClick={(e) => scrollToSection(e, 'how')} className="hover:text-royal dark:hover:text-[#0c96fe]">{t.howToOrder}</a>
              <a href="#contact" onClick={(e) => scrollToSection(e, 'contact')} className="hover:text-royal dark:hover:text-[#0c96fe]">{t.contact}</a>
            </>
          )}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            onClick={toggleTheme}
            className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white hover:bg-stone-dark dark:border-[#2e3237] dark:bg-[#26292e] dark:hover:bg-[#2e3237] sm:min-h-11 sm:min-w-11"
            aria-label={dark ? 'Light mode' : 'Dark mode'}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="flex shrink-0 rounded-full border border-line bg-white p-1 text-[11px] font-semibold dark:border-[#2e3237] dark:bg-[#26292e] sm:text-xs">
            <button
              onClick={() => setLang('bn')}
              className={`min-h-8 rounded-full px-2 sm:px-3 ${lang === 'bn' ? 'bg-royal text-white' : 'text-ink-soft dark:text-[#c9cdc4]'}`}
            >
              বাংলা
            </button>
            <button
              onClick={() => setLang('en')}
              className={`min-h-8 rounded-full px-2 sm:px-3 ${lang === 'en' ? 'bg-royal text-white' : 'text-ink-soft dark:text-[#c9cdc4]'}`}
            >
              EN
            </button>
          </div>
          <button
            onClick={onCart}
            className="relative inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-full bg-royal text-white sm:min-h-11 sm:min-w-11"
            aria-label={t.cart}
          >
            <ShoppingBag size={18} />
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>
      {mobileNav && (
        <nav className="border-t border-line bg-stone px-4 py-3 dark:border-[#2e3237] dark:bg-[#1d1f24] lg:hidden">
          <div className="flex flex-col gap-1 text-base font-medium">
            <a href={GATEWAY_URL} onClick={() => setMobileNav(false)} className="rounded-lg px-3 py-3 hover:bg-stone-dark dark:hover:bg-[#26292e]">{t.home}</a>
            <a href="#/shop" onClick={() => setMobileNav(false)} className="rounded-lg px-3 py-3 hover:bg-stone-dark dark:hover:bg-[#26292e]">{t.shop}</a>
            {!isCheckout && (
              <>
                <a href="#how" onClick={(e) => { setMobileNav(false); scrollToSection(e, 'how'); }} className="rounded-lg px-3 py-3 hover:bg-stone-dark dark:hover:bg-[#26292e]">{t.howToOrder}</a>
                <a href="#contact" onClick={(e) => { setMobileNav(false); scrollToSection(e, 'contact'); }} className="rounded-lg px-3 py-3 hover:bg-stone-dark dark:hover:bg-[#26292e]">{t.contact}</a>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}

/* ---------------- Home ---------------- */
/* Layout UNCHANGED (Jaber) — only dark-mode colours added so both modes
   look right. The hero banner keeps object-cover. */

function Home({
  t,
  lang,
  site,
  live,
}: {
  t: Record<string, string>;
  lang: Lang;
  site: SiteSettings;
  live: LiveCatalogue;
}) {
  const hero = PRODUCTS[0];
  return (
    <>
      {/* The one and only main hero — FabriLife model, as Jaber decided
          2026-11-29: ONLY the big image, no headline, no tagline, no text
          on the image. Same as the gateway hero: the image is a link to
          the shop, two small Apple-style pill buttons at the bottom
          centre. The hero banner keeps object-cover (only product photos
          are object-contain — never cropped).
          Image priority: Jaber's own heroImageUrl always wins; otherwise
          the demo hero banner while demos are on; when demos are off and
          no heroImageUrl is set, the fallback is the first product's photo. */}
      <section className="relative">
        <a href="#/shop" className="block">
          <img
            src={site.heroImageUrl || (site.showDemo ? DEMO_HERO_BANNER : hero.gallery[0])}
            alt={lang === 'bn' ? hero.nameBn : hero.name}
            width={2736}
            height={912}
            fetchPriority="high"
            loading="eager"
            decoding="async"
            className="h-[60vh] min-h-[380px] w-full object-cover sm:h-[66vh]"
          />
        </a>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/30 to-transparent"
        />
        {/* Small Apple-style pill buttons, centred at the bottom — quiet, not bold. */}
        <div className="absolute inset-x-0 bottom-5 flex flex-wrap items-center justify-center gap-2 px-4">
          <a
            href="#/shop"
            className="inline-flex min-h-9 items-center justify-center rounded-full bg-[#161a1d]/90 px-5 text-xs font-semibold tracking-[0.12em] text-white backdrop-blur transition-colors hover:bg-[#161a1d] dark:bg-black/85 dark:hover:bg-black"
          >
            {t.shopNow}
          </a>
          <a
            href="#/shop"
            className="inline-flex min-h-9 items-center justify-center rounded-full bg-white/90 px-5 text-xs font-semibold tracking-[0.12em] text-[#161a1d] backdrop-blur transition-colors hover:bg-white dark:bg-[#f0f2ed]/90 dark:text-[#161a1d] dark:hover:bg-[#f0f2ed]"
          >
            {t.viewCollection}
          </a>
        </div>
      </section>

      {/* Home v2 sections (gateway layout): New Arrivals first, then
          Featured, then one section per group. See HomeSections below. */}
      <HomeSections t={t} lang={lang} site={site} live={live} />

      <section className="mx-auto max-w-6xl px-4 pb-4 sm:px-6">
        <h2 className="font-display text-3xl font-semibold text-pine dark:text-[#f0f2ed]">{t.categories}</h2>
        <div className="mt-5 flex flex-wrap gap-2">
          {categoriesOf(visibleProducts(site, live)).map((c) => (
            <a
              key={c}
              href={`#/shop/category/${encodeURIComponent(c)}`}
              className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-5 text-sm font-semibold hover:border-royal hover:text-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:hover:border-[#0c96fe] dark:hover:text-[#0c96fe]"
            >
              {c}
            </a>
          ))}
        </div>
      </section>

      {/* Why Neyli Life — editorial split, rebuilt 2026-11-29 (Jaber):
          the 3-box card system is gone. Left: one real product photo
          (the linen shirt — object-contain, never cropped, links to
          its product page). Right: the same three points as a quiet
          numbered editorial list, hairline rules between them, no
          boxes, no clutter. Same texts, Bengali first, both modes. */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-12">
        <div className="grid items-start gap-8 md:grid-cols-[42%_58%] md:gap-10">
          <a
            href="#/product/breathable-linen-casual-shirt"
            className="block overflow-hidden rounded-2xl border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]"
            aria-label={lang === 'bn' ? PRODUCTS[1].nameBn : PRODUCTS[1].name}
          >
            <img
              src={PRODUCTS[1].gallery[0]}
              alt={lang === 'bn' ? PRODUCTS[1].nameBn : PRODUCTS[1].name}
              loading="lazy"
              decoding="async"
              className="aspect-square w-full object-contain"
            />
          </a>
          <div>
            <h2 className="font-display text-3xl font-semibold text-pine dark:text-[#f0f2ed]">{t.whyTitle}</h2>
            <ol className="mt-6 divide-y divide-line dark:divide-[#2e3237]">
              {[
                { n: lang === 'bn' ? '০১' : '01', title: t.why1, text: t.why1Text },
                { n: lang === 'bn' ? '০২' : '02', title: t.why2, text: t.why2Text },
                { n: lang === 'bn' ? '০৩' : '03', title: t.why3, text: t.why3Text },
              ].map((p) => (
                <li key={p.n} className="flex gap-5 py-5 first:pt-1 last:pb-0">
                  <span className="font-display text-2xl font-semibold text-accent-deep dark:text-accent-light">
                    {p.n}
                  </span>
                  <div>
                    <h3 className="text-lg font-bold text-pine dark:text-[#f0f2ed]">{p.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted dark:text-[#9aa0a6]">{p.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </>
  );
}

/* ---------------- Home v2 sections (gateway layout) ----------------
   Order: New Arrivals FIRST, Featured second, then one section per
   group (Topwear, Bottomwear, Traditional). Sections are determined by
   REAL products only — a group section exists only if it has real
   products — then FILLED with demos (real first in original order,
   then demos in catalogue order) so the page looks full.
   - New Arrivals: up to 10 small square thumbs (2 real new + 8 demo
     new), NO hero, 2 rows of 5.
   - Featured / groups: hero + up to 6 small thumbs. The hero is the
     section's first REAL product with the featured flag, else its first
     REAL product — NEVER a demo — and it never also appears in the
     thumbs. Featured's real products (tee, linen shirt, polo) carry the
     featured flag, same as the gateway; its hero is the real tee and
     its thumbs are the other 2 real featured + the 4 demo featured.
   - Small thumbs: compact square, price pill only (like the gateway),
     linking to the product page. Tight section gaps.
   - Every section ends with its "আরো দেখুন" (View More) button
     linking to #/shop. Product photos stay object-contain (no-crop). */

interface HomeSection {
  key: string;
  eyebrow: string;
  title: string;
  products: Product[];
  /** false for New Arrivals: no big hero — just the thumbs. */
  hero: boolean;
  /** The section's hero product (a REAL product, never a demo). */
  heroProduct?: Product;
}

function HomeSections({
  t,
  lang,
  site,
  live,
}: {
  t: Record<string, string>;
  lang: Lang;
  site: SiteSettings;
  live: LiveCatalogue;
}) {
  const all = visibleProducts(site, live);
  const demos = all.filter((p) => p.demo);
  // Real products = built-in + live admin products (never demos). A
  // live product lands in New Arrivals / Featured / its group section
  // exactly like a built-in one, via its admin flags and group.
  const real = realProducts(live);
  const sections: HomeSection[] = [];

  // 1) New Arrivals — real new first, then demo new (2 + 8 = 10).
  const newList = [...real.filter((p) => p.isNew), ...demos.filter((p) => p.isNew)];
  if (newList.length > 0) {
    sections.push({ key: 'new', eyebrow: 'NEW', title: t.newArrivals, products: newList, hero: false });
  }

  // 2) Featured — real featured first (tee, linen shirt, polo carry the
  // flag today), then demo featured.
  const featuredList = [...real.filter((p) => p.featured), ...demos.filter((p) => p.featured)];
  if (featuredList.length > 0) {
    sections.push({
      key: 'featured',
      eyebrow: 'FEATURED',
      title: t.featured,
      products: featuredList,
      hero: true,
      heroProduct: real.find((p) => p.featured) ?? real[0],
    });
  }

  // 3) One section per group, in fixed order — only groups with real
  // products get a section; demos fill after the real ones.
  for (const g of ['topwear', 'bottomwear', 'traditional'] as const) {
    const realGroup = real.filter((p) => p.group === g);
    if (realGroup.length === 0) continue;
    sections.push({
      key: `group-${g}`,
      eyebrow: g.toUpperCase(),
      title: t[g],
      products: [...realGroup, ...demos.filter((p) => p.group === g)],
      hero: true,
      heroProduct: realGroup.find((p) => p.featured) ?? realGroup[0],
    });
  }

  return (
    <>
      {sections.map((section) => (
        <HomeSectionBlock key={section.key} section={section} t={t} lang={lang} />
      ))}
    </>
  );
}

function HomeSectionBlock({
  section,
  t,
  lang,
}: {
  section: HomeSection;
  t: Record<string, string>;
  lang: Lang;
}) {
  const hero = section.hero ? section.heroProduct : undefined;
  const thumbs = hero
    ? section.products.filter((p) => p.slug !== hero.slug).slice(0, 6)
    : section.products.slice(0, 10);
  // View More / section-name link (P2-24): a group section opens its own
  // first category, not the unfiltered shop; New Arrivals / Featured span
  // categories, so they keep the generic shop link.
  const shopLink =
    section.key.startsWith('group-') && section.products[0]
      ? `#/shop/category/${encodeURIComponent(section.products[0].category)}`
      : '#/shop';
  return (
    <section className="mx-auto max-w-6xl px-4 py-2 sm:px-6 md:py-3">
      {/* Thin eyebrow label only (Jaber, 2026-11-29: keep the thin
          TOPWEAR / BOTTOMWEAR line, in the gap). The big section title
          moved ONTO the hero image (bottom, small, light); a section
          with no hero keeps its name here, small. */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-deep">{section.eyebrow}</p>
          {!hero && (
            <h2 className="mt-1 text-base font-semibold text-pine dark:text-[#f0f2ed]">
              <a href={shopLink} className="transition-colors hover:text-royal dark:hover:text-[#0c96fe]">
                {section.title}
              </a>
            </h2>
          )}
        </div>
      </div>
      {/* 5-column grid (gateway geometry): the big hero takes 2 cols ×
          2 rows (= 4 small thumbs); beside it, 3 columns of square
          thumbs. New Arrivals has no hero — just the thumbs. */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {hero && (
          <div className="relative col-span-2 lg:row-span-2">
            <a
              href={`#/product/${hero.slug}`}
              className="relative block overflow-hidden rounded-md border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]"
            >
              <img
                src={hero.image}
                alt={lang === 'bn' ? hero.nameBn : hero.name}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full object-contain"
              />
              {/* Bottom fade so the section name reads on any photo. */}
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent" />
            </a>
            {/* Section name ON the hero image — bottom-left, small and
                light (Jaber, 2026-11-29, FabriLife screenshot). Tapping
                it opens the shop. */}
            <a
              href={shopLink}
              className="absolute bottom-3 left-3 z-10 max-w-[85%] truncate text-sm font-medium text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] transition-opacity hover:opacity-85 sm:text-base"
            >
              {section.title}
            </a>
          </div>
        )}
        {thumbs.map((p) => (
          <HomeThumb key={p.id} product={p} lang={lang} />
        ))}
      </div>
      <div className="mt-2 flex justify-end">
        <a
          href={shopLink}
          className="inline-flex min-h-11 items-center gap-1 rounded-md border border-line bg-white px-4 text-sm font-semibold shadow-sm transition-colors hover:border-royal hover:text-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:hover:border-[#0c96fe] dark:hover:text-[#0c96fe]"
        >
          {t.viewMore} <ChevronRight size={15} />
        </a>
      </div>
    </section>
  );
}

/** Small square thumb (gateway style): the whole card is a link, NO name
    and NO badges on the card — only the price pill. The photo is never
    cropped (object-contain); the name lives on the product page. */
function HomeThumb({ product, lang }: { product: Product; lang: Lang }) {
  return (
    <a
      href={`#/product/${product.slug}`}
      className="relative block overflow-hidden rounded-md border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]"
    >
      <img
        src={product.image}
        alt={lang === 'bn' ? product.nameBn : product.name}
        loading="lazy"
        decoding="async"
        className="aspect-square w-full object-contain"
      />
      <span className="taka absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-xs font-bold tabular-nums text-[#161a1d] shadow-[0_1px_6px_rgba(0,0,0,0.15)] dark:bg-[#26292e] dark:text-[#f0f2ed]">
        {formatTaka(product.price)}
      </span>
    </a>
  );
}

/* ---------------- Product card / Shop ---------------- */

/** Discount math — ONLY when a real compare-at price exists. No product
    has one today, so no badge / Save tag / % off is ever shown. */
function discountOf(p: Product): { pct: number; save: number } | null {
  if (!p.compareAt || p.compareAt <= p.price) return null;
  return {
    pct: Math.round((1 - p.price / p.compareAt) * 100),
    save: p.compareAt - p.price,
  };
}

/** Swatch background for a colour option: the curated true-colour hex
    when the name maps to one, otherwise the colour's own photo cropped
    into the dot — always the true colour, never a guessed one. */
function swatchStyle(c: ProductColor): CSSProperties {
  const hex = colorHex(c.name);
  if (hex) return { backgroundColor: hex };
  return { backgroundImage: `url(${c.image})`, backgroundSize: 'cover', backgroundPosition: 'center' };
}

function ProductCard({
  t,
  lang,
  product,
  onAdd,
  added,
  demoNote,
  badge,
  layout,
  site,
}: {
  t: Record<string, string>;
  lang: Lang;
  product: Product;
  onAdd: (p: Product) => void;
  added: boolean;
  demoNote: boolean;
  badge?: string;
  layout: 'home' | 'shop';
  site: SiteSettings;
}) {
  const disc = discountOf(product);
  // "Free Delivery" tag — only when this product alone reaches the
  // free-delivery threshold (subtotal-based; 4 of the 5 do today).
  const freeDeliveryTag = product.price >= site.freeDeliveryMin;

  if (layout === 'shop') {
    // FabriLife category-page card: discount badge top-left (only with a
    // real compare-at price), Free Delivery tag bottom-left on the image,
    // name, green Save tag (only with compare-at), price + strikethrough
    // + % off (only with compare-at), round cart button bottom-right.
    // Product photos are NEVER cropped: object-contain.
    return (
      <article className="overflow-hidden rounded-xl border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]">
        <a href={`#/product/${product.slug}`} className="relative block bg-stone dark:bg-[#26292e]">
          {disc && (
            <span className="absolute left-2 top-2 z-10 rounded bg-[#e11d48] px-2 py-0.5 text-[11px] font-bold text-white">
              -{disc.pct}%
            </span>
          )}
          <img
            src={product.image}
            alt={product.name}
            className="aspect-square w-full object-contain"
            loading="lazy"
          />
          {freeDeliveryTag && (
            <span className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded bg-[#059669] px-2 py-0.5 text-[11px] font-semibold text-white">
              <Truck size={11} /> {t.freeDeliveryTag}
            </span>
          )}
        </a>
        <div className="p-3">
          <a href={`#/product/${product.slug}`}>
            <h3 className="text-sm font-semibold leading-snug text-pine dark:text-[#f0f2ed]">
              {lang === 'bn' ? product.nameBn : product.name}
            </h3>
          </a>
          {disc && (
            <span className="mt-1.5 inline-block rounded bg-[#dcfce7] px-2 py-0.5 text-[11px] font-bold text-[#15803d] dark:bg-[#14532d] dark:text-[#86efac]">
              {t.saveTag} {formatTaka(disc.save)}
            </span>
          )}
          <div className="mt-2 flex items-end justify-between gap-2">
            <p className="taka text-base font-bold text-pine dark:text-[#f0f2ed]">
              {formatTaka(product.price)}
              {disc && (
                <>
                  {' '}
                  <span className="text-xs font-medium text-muted line-through dark:text-[#9aa0a6]">
                    {formatTaka(product.compareAt!)}
                  </span>{' '}
                  <span className="text-xs font-semibold text-[#e11d48]">-{disc.pct}%</span>
                </>
              )}
            </p>
            <button
              onClick={() => onAdd(product)}
              aria-label={t.addToCart}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${
                added ? 'bg-[#059669]' : 'bg-ink hover:bg-pine dark:bg-[#f0f2ed] dark:text-[#161a1d] dark:hover:bg-white'
              }`}
            >
              {added ? <Check size={17} /> : <ShoppingBag size={17} />}
            </button>
          </div>
          {demoNote && (
            <p className="mt-2 text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">
              {lang === 'bn' ? 'এই পণ্যটি এখনো পাওয়া যাচ্ছে না' : 'Not available yet'}
            </p>
          )}
        </div>
      </article>
    );
  }

  // Home card — original layout, only object-contain + dark colours.
  return (
    <article className="relative overflow-hidden rounded-2xl border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]">
      {badge && (
        <span className="absolute left-3 top-3 z-10 rounded-full bg-accent px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow">
          {badge}
        </span>
      )}
      <a href={`#/product/${product.slug}`} className="block bg-stone dark:bg-[#26292e]">
        <img
          src={product.image}
          alt={product.name}
          className="aspect-square w-full object-contain"
          loading="lazy"
        />
      </a>
      <div className="p-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-royal dark:text-[#0c96fe]">{product.category}</p>
        <a href={`#/product/${product.slug}`}>
          {/* Compact card text (Jaber, 2026-11-29 — FabriLife scale):
              small name, modest bold price. No Save tag / % off here:
              the shop has no real compare-at prices, so nothing is shown. */}
          <h3 className="mt-1 text-sm font-semibold leading-snug text-pine dark:text-[#f0f2ed]">
            {lang === 'bn' ? product.nameBn : product.name}
          </h3>
        </a>
        <p className="mt-1 text-xs text-muted dark:text-[#9aa0a6]">{product.fabric}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="taka text-sm font-bold text-accent-deep">{formatTaka(product.price)}</p>
          <span className="rounded-full bg-stone px-2.5 py-1 text-[11px] font-semibold text-ink-soft dark:bg-[#26292e] dark:text-[#c9cdc4]">
            {product.sizes.join(' · ')}
          </span>
        </div>
        <div className="mt-4 flex gap-2">
          <button
            onClick={() => onAdd(product)}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-3 text-sm font-semibold text-white hover:bg-accent-deep"
          >
            {added ? <Check size={16} /> : <ShoppingBag size={16} />}
            {added ? (lang === 'bn' ? 'যোগ হয়েছে' : 'Added') : t.addToCart}
          </button>
          <a
            href={`#/product/${product.slug}`}
            className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold dark:border-[#2e3237]"
          >
            {t.viewProduct}
          </a>
        </div>
        {demoNote && (
          <p className="mt-3 text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">
            {lang === 'bn' ? 'এই পণ্যটি এখনো পাওয়া যাচ্ছে না' : 'Not available yet'}
          </p>
        )}
      </div>
    </article>
  );
}

const AUDIENCE_PILLS: { key: '' | Audience; labelKey: string }[] = [
  { key: '', labelKey: 'allAudiences' },
  { key: 'men', labelKey: 'audMen' },
  { key: 'women', labelKey: 'audWomen' },
  { key: 'teens', labelKey: 'audTeens' },
  { key: 'kids', labelKey: 'audKids' },
];

/** Does a product belong to a top audience? Teens matches teens /
    teens-boys / teens-girls; Kids matches kids / kids-boys / kids-girls.
    Teens is SEPARATE from Kids, never nested inside it. */
function matchesAudience(p: Product, aud: '' | Audience): boolean {
  if (!aud) return true;
  if (!p.audience) return false;
  if (aud === 'teens') return p.audience === 'teens' || p.audience === 'teens-boys' || p.audience === 'teens-girls';
  if (aud === 'kids') return p.audience === 'kids' || p.audience === 'kids-boys' || p.audience === 'kids-girls';
  return p.audience === aud;
}

function Shop({
  t,
  lang,
  onAdd,
  added,
  demoNote,
  site,
  live,
  initialCategory,
  initialAudience,
}: {
  t: Record<string, string>;
  lang: Lang;
  onAdd: (p: Product) => void;
  added: string;
  demoNote: string;
  site: SiteSettings;
  live: LiveCatalogue;
  initialCategory?: string;
  initialAudience?: string;
}) {
  const [cat, setCat] = useState(initialCategory ?? 'all');
  const [aud, setAud] = useState<'' | Audience>(
    initialAudience === 'men' || initialAudience === 'women' || initialAudience === 'teens' || initialAudience === 'kids'
      ? initialAudience
      : '',
  );
  const [query, setQuery] = useState('');
  const [offer, setOffer] = useState<'all' | 'new' | 'freedelivery'>('all');

  // A new deep link (#/shop/category/… or #/shop/audience/…) remounts the
  // Shop (key in App), so the initial values above are enough.
  const audLabelKey =
    aud === 'men' ? 'audMen' : aud === 'women' ? 'audWomen' : aud === 'teens' ? 'audTeens' : aud === 'kids' ? 'audKids' : '';
  const activeLabel = cat !== 'all' ? cat : audLabelKey ? t[audLabelKey] : null;

  // Demo fillers are displayed products: they appear in the grid and
  // in the category counts below. Their card buttons stay inert via
  // the demo guard in addToCart (App). Live admin products are in
  // this list too, with their real categories.
  const all = visibleProducts(site, live);
  const categories = categoriesOf(all);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((p) => {
      if (cat !== 'all' && p.category !== cat) return false;
      if (!matchesAudience(p, aud)) return false;
      if (offer === 'new' && !p.isNew) return false;
      if (offer === 'freedelivery' && p.price < site.freeDeliveryMin) return false;
      if (q && !(p.name.toLowerCase().includes(q) || p.nameBn.includes(query.trim()) || p.category.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [all, cat, aud, query, offer, site.freeDeliveryMin]);

  const hasFilter = cat !== 'all' || aud !== '' || offer !== 'all' || query.trim() !== '';
  const clearAll = () => {
    setCat('all');
    setAud('');
    setQuery('');
    setOffer('all');
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-8">
      {/* Breadcrumb */}
      <nav className="flex flex-wrap items-center gap-1.5 text-sm text-muted dark:text-[#9aa0a6]" aria-label="Breadcrumb">
        <a href={GATEWAY_URL} className="hover:text-royal dark:hover:text-[#0c96fe]">{t.home}</a>
        <ChevronRight size={14} />
        <a href="#/shop" className="hover:text-royal dark:hover:text-[#0c96fe]">{t.breadcrumbShop}</a>
        {activeLabel && (
          <>
            <ChevronRight size={14} />
            <span className="font-semibold text-pine dark:text-[#f0f2ed]">{activeLabel}</span>
          </>
        )}
        {hasFilter && (
          <button onClick={clearAll} className="ml-2 font-semibold text-royal underline dark:text-[#0c96fe]">
            {t.clearFilters}
          </button>
        )}
      </nav>

      <div className="mt-4 flex gap-6 lg:gap-8">
        {/* Left sidebar — Special Offers + Categories with real counts */}
        <aside className="hidden w-52 shrink-0 md:block">
          <h2 className="text-sm font-bold text-[#e11d48]">{t.specialOffers}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            <li>
              <button
                onClick={() => setOffer('new')}
                className={`w-full rounded-lg px-2 py-1.5 text-left hover:bg-stone-dark dark:hover:bg-[#26292e] ${offer === 'new' ? 'font-bold text-royal dark:text-[#0c96fe]' : ''}`}
              >
                {t.newArrivals}
              </button>
            </li>
            <li>
              <button
                onClick={() => setOffer('freedelivery')}
                className={`w-full rounded-lg px-2 py-1.5 text-left hover:bg-stone-dark dark:hover:bg-[#26292e] ${offer === 'freedelivery' ? 'font-bold text-royal dark:text-[#0c96fe]' : ''}`}
              >
                {t.freeDeliveryOffer} · {formatTaka(site.freeDeliveryMin)}+
              </button>
            </li>
            <li>
              <button
                onClick={() => setOffer('all')}
                className={`w-full rounded-lg px-2 py-1.5 text-left hover:bg-stone-dark dark:hover:bg-[#26292e] ${offer === 'all' ? 'font-bold text-royal dark:text-[#0c96fe]' : ''}`}
              >
                {t.allProducts}
              </button>
            </li>
          </ul>
          <h2 className="mt-6 border-t border-line pt-4 text-sm font-bold dark:border-[#2e3237]">{t.categories}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            <li>
              <button
                onClick={() => setCat('all')}
                className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-stone-dark dark:hover:bg-[#26292e] ${cat === 'all' ? 'font-bold text-royal dark:text-[#0c96fe]' : ''}`}
              >
                <span>{t.allProducts}</span>
                <span className="text-xs text-muted dark:text-[#9aa0a6]">{all.length}</span>
              </button>
            </li>
            {categories.map((c) => {
              const n = all.filter((p) => p.category === c).length;
              return (
                <li key={c}>
                  <button
                    onClick={() => setCat(c)}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-stone-dark dark:hover:bg-[#26292e] ${cat === c ? 'font-bold text-royal dark:text-[#0c96fe]' : ''}`}
                  >
                    <span>{c}</span>
                    <span className="text-xs text-muted dark:text-[#9aa0a6]">{n}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Main column */}
        <div className="min-w-0 flex-1">
          {/* Search bar */}
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted dark:text-[#9aa0a6]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="min-h-12 w-full rounded-lg border border-line bg-white pl-10 pr-4 text-sm outline-none focus:border-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:focus:border-[#0c96fe]"
            />
          </div>

          {/* Audience filter pills — Men / Women / Teens / Kids (separate).
              Hidden entirely while no product carries an audience (P1-14):
              every pill would only ever show the empty state. */}
          {all.some((p) => !!p.audience) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {AUDIENCE_PILLS.map(({ key, labelKey }) => (
                <button
                  key={key || 'all'}
                  onClick={() => setAud(key)}
                  className={`min-h-10 rounded-full px-4 text-sm font-semibold ${
                    aud === key
                      ? 'bg-royal text-white'
                      : 'border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]'
                  }`}
                >
                  {t[labelKey]}
                </button>
              ))}
            </div>
          )}

          {/* Category chips row with counts */}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => setCat('all')}
              className={`min-h-9 rounded-full px-3.5 text-xs font-semibold ${cat === 'all' ? 'bg-pine text-white dark:bg-[#f0f2ed] dark:text-[#161a1d]' : 'border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]'}`}
            >
              {t.allProducts} · {all.length}
            </button>
            {categories.map((c) => {
              const n = all.filter((p) => p.category === c).length;
              return (
                <button
                  key={c}
                  onClick={() => setCat(c)}
                  className={`min-h-9 rounded-full px-3.5 text-xs font-semibold ${cat === c ? 'bg-pine text-white dark:bg-[#f0f2ed] dark:text-[#161a1d]' : 'border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]'}`}
                >
                  {c} · {n}
                </button>
              );
            })}
          </div>

          <p className="mt-5 text-sm text-muted dark:text-[#9aa0a6]">
            {list.length} {t.showingCount}
            {activeLabel ? ` — ${activeLabel}` : ''}
          </p>

          {list.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-line bg-white px-6 py-14 text-center dark:border-[#2e3237] dark:bg-[#1d1f24]">
              <p className="text-lg font-semibold">
                {query.trim() ? t.emptySearch : t.emptyCategory}
              </p>
              <p className="mt-2 text-sm text-muted dark:text-[#9aa0a6]">
                {query.trim() ? t.emptySearchSub : t.emptyCategorySub}
              </p>
              <button
                onClick={clearAll}
                className="mt-6 inline-flex min-h-11 items-center rounded-full bg-royal px-6 text-sm font-semibold text-white"
              >
                {t.allProducts}
              </button>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {list.map((p) => (
                <ProductCard key={p.id} t={t} lang={lang} product={p} onAdd={onAdd} added={added === p.slug} demoNote={demoNote === p.slug} layout="shop" site={site} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Product detail ---------------- */

/* ---------------- Product detail ----------------
   Redesigned 2026-11-29, polished 2026-11-30 to Jaber's refined bar:
   NOT literally "world's best" — the page must FEEL completely expert,
   very user-friendly and very aesthetic to the eye. Studied what makes
   expert ecommerce pages feel that way (Nike, Apple, Zara, FabriLife,
   Amazon, top Shopify stores / Baymard 2026) and distilled one
   minimalist Nelly Life page: clear visual hierarchy (photo → title →
   price → options → primary action), generous-but-tight spacing,
   readable type scale, an obvious primary action, effortless variant
   picking, trust without clutter, and a gallery that feels rich even
   with one photo (restored thumbnail strip below).
   - Nike: photography speaks, pill CTAs, contextual labels, sticky
     Add-to-Bag on mobile, sale = crossed-out price + % badge.
   - Apple: step-by-step configuration in one flow, live price/total as
     selections change, sticky buy bar with name + price + Buy pill.
   - Zara: big high-res images dominate, minimal copy, related items
     below the fold.
   - FabriLife: price + strikethrough + % Off in one line, "Free
     Shipping on this product", size buttons showing the current pick,
     Easy Returns trust block, fabric + details below.
   - Amazon: buy box (title, price, variations), delivery and returns
     next to the button, total cost near the buy section.
   - Shopify top stores / Baymard 2026: sticky buy bar on mobile,
     trust badges near the CTA, variant buttons (never dropdowns),
     44px+ CTAs, first image never lazy-loaded.
   Logic untouched: prices, stock/resolve, checkout calls, demo guard,
   and both buttons behave exactly as before. */

function ProductDetail({
  t,
  lang,
  product,
  onAdd,
  onBuyNow,
  site,
  live,
  demoNote,
}: {
  t: Record<string, string>;
  lang: Lang;
  product: Product;
  onAdd: (p: Product, color: ProductColor, size: string, qty: number) => void;
  onBuyNow: (p: Product, color: ProductColor, size: string, qty: number) => void;
  site: SiteSettings;
  live: LiveCatalogue;
  demoNote: string;
}) {
  const [color, setColor] = useState(product.colors[0]);
  const [size, setSize] = useState(product.sizes[0]);
  const [qty, setQtyState] = useState(1);
  const [img, setImg] = useState(product.image);
  const [added, setAdded] = useState(false);
  // Sticky mobile buy bar (Nike/Shopify pattern): appears once the inline
  // buy buttons have scrolled out of view. Presentation only — it calls
  // the same onBuyNow with the same selected variant.
  const ctaRef = useRef<HTMLDivElement | null>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);

  useEffect(() => {
    setColor(product.colors[0]);
    setSize(product.sizes[0]);
    setImg(product.image);
    setQtyState(1);
  }, [product]);

  useEffect(() => {
    const onScroll = () => {
      const el = ctaRef.current;
      const show = !!el && el.getBoundingClientRect().bottom < 0;
      setShowStickyBar((prev) => (prev === show ? prev : show));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // NO WhatsApp ordering anywhere — ordering is website-only, via the
  // own checkout. The old green waSingle button is gone.
  const disc = discountOf(product);
  const gallery = product.gallery.length > 0 ? product.gallery : [product.image];
  // Thumbnail strip — ALWAYS exactly 4 cells (Jaber's approved design,
  // 2026-11-30): if the product has 4+ photos show the first 4; if fewer,
  // repeat the available photo(s) to fill 4 cells (1 photo → same photo
  // 4 times). Each cell maps back to its real image index, so the
  // "n / total" counter above stays honest (it counts real photos).
  const thumbs = Array.from({ length: 4 }, (_, i) => gallery[i % gallery.length]);
  const gi = Math.max(0, gallery.indexOf(img));
  const freeShip = product.price >= site.freeDeliveryMin;
  const total = product.price * qty;

  const showPrev = () => setImg(gallery[(gi - 1 + gallery.length) % gallery.length]);
  const showNext = () => setImg(gallery[(gi + 1) % gallery.length]);

  return (
    <section className="mx-auto max-w-6xl px-4 pb-24 pt-5 sm:px-6 md:py-10">
      <button onClick={() => go('shop')} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-muted transition-colors hover:text-pine dark:text-[#9aa0a6] dark:hover:text-[#f0f2ed]">
        <ChevronLeft size={16} /> {t.backToShop}
      </button>
      <div className="mt-4 grid gap-6 md:grid-cols-2 md:gap-10 lg:gap-14">
        {/* Gallery — sticky on desktop while the buy box scrolls (Apple).
            Square photos, never cropped (object-contain). */}
        <div className="md:sticky md:top-24 md:self-start">
          {/* Main photo — soft lift shadow so the frame sits above the
              page instead of flattening into it; the photo itself
              stays object-contain, never cropped. */}
          <div className="relative overflow-hidden rounded-3xl border border-line bg-stone shadow-[0_2px_24px_rgba(11,42,74,0.07)] dark:border-[#2e3237] dark:bg-[#26292e]">
            <img src={img} alt={product.name} className="aspect-square w-full object-contain" />
            {disc && (
              <span className="absolute left-3 top-3 z-10 rounded-full bg-[#e11d48] px-2.5 py-1 text-xs font-bold text-white">
                -{disc.pct}%
              </span>
            )}
            {product.isNew && (
              <span className="absolute right-3 top-3 z-10 rounded-full bg-pine px-2.5 py-1 text-xs font-bold text-white dark:bg-[#0c63e5]">
                {t.newTag}
              </span>
            )}
            {gallery.length > 1 && (
              <>
                <button
                  onClick={showPrev}
                  aria-label={lang === 'bn' ? 'আগের ছবি' : 'Previous photo'}
                  className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-pine shadow-sm backdrop-blur transition hover:bg-white dark:bg-[#1d1f24]/90 dark:text-[#f0f2ed]"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  onClick={showNext}
                  aria-label={lang === 'bn' ? 'পরের ছবি' : 'Next photo'}
                  className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-pine shadow-sm backdrop-blur transition hover:bg-white dark:bg-[#1d1f24]/90 dark:text-[#f0f2ed]"
                >
                  <ChevronRight size={18} />
                </button>
                <span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white">
                  {gi + 1} / {gallery.length}
                </span>
              </>
            )}
          </div>
          {/* Thumbnail strip — ALWAYS exactly 4 cells (Jaber-approved,
              2026-11-30): the original showed it whenever there was at
              least one photo (source/.../ProductDetailPage.tsx:555:
              selectedColorGallery.length > 0, mt-4 grid grid-cols-4
              gap-2), and with one photo the same photo repeats across
              all 4 cells. Square photos, object-contain, active ring on
              the selected photo (all cells showing it ring together).
              Arrows + counter above stay gated to 2+ photos — they make
              no sense with one photo. */}
          {gallery.length > 0 && (
            <div className="mt-4 grid grid-cols-4 gap-2">
              {thumbs.map((g, i) => (
                <button
                  key={i}
                  onClick={() => setImg(g)}
                  aria-label={lang === 'bn' ? `ছবি ${(i % gallery.length) + 1}` : `Photo ${(i % gallery.length) + 1}`}
                  aria-pressed={img === g}
                  className={`aspect-square w-full overflow-hidden rounded-xl border-2 bg-stone transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal dark:bg-[#26292e] ${img === g ? 'border-royal shadow-sm' : 'border-line hover:border-royal/60 dark:border-[#2e3237]'}`}
                >
                  <img src={g} alt="" className="h-full w-full object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Buy box — Apple step-by-step order: title, price, options,
            quantity + live total, buttons, trust. */}
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-royal dark:text-[#0c96fe]">{product.category}</p>
          <h1 className="font-display mt-2 text-3xl font-semibold leading-tight text-pine dark:text-[#f0f2ed] md:text-4xl">
            {lang === 'bn' ? product.nameBn : product.name}
          </h1>
          {/* Price — FabriLife line: price + strikethrough + % pill +
              Save pill, all in ONE line so nothing dangles below it.
              A breath more air under the title (mt-4) so the price —
              the second thing the eye meets — has room to land. */}
          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-2">
            <span className="taka text-[1.75rem] font-bold leading-none text-accent-deep md:text-3xl">
              {formatTaka(product.price)}
            </span>
            {disc && (
              <>
                <span className="taka text-base font-medium text-muted line-through dark:text-[#9aa0a6]">
                  {formatTaka(product.compareAt!)}
                </span>
                <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-white">
                  -{disc.pct}%
                </span>
                <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-xs font-bold text-[#15803d] dark:bg-[#14532d] dark:text-[#86efac]">
                  {t.saveTag} {formatTaka(disc.save)}
                </span>
              </>
            )}
            {freeShip && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#059669] px-2 py-0.5 text-xs font-bold text-white">
                <Truck size={11} /> {t.freeDeliveryTag}
              </span>
            )}
          </p>

          {/* Colour — crafted selector (Jaber, 2026-11-30): the colour
              NAME in clear type + a refined swatch dot beside it, not
              just slapped on. Each option is a small pill in the same
              language as the size pills (rounded-full, hairline
              border, min-h-11). The swatch is a true-colour 28px dot
              with a soft ring and a whisper of shadow so even white
              reads on white; the SELECTED pill is solid brand royal
              blue with white text — exactly like a selected size pill
              — and its swatch gains a white ring, so the pick is
              unmistakable but elegant. Unselected swatches keep calm
              neutral rings that fit the light-black/stone palette in
              both modes. */}
          <div className="mt-6 border-t border-line pt-6 dark:border-[#2e3237]">
            <p className="text-sm font-semibold text-pine dark:text-[#f0f2ed]">
              {t.color}{' '}
              <span className="font-normal text-muted dark:text-[#9aa0a6]">
                — {lang === 'bn' ? color.nameBn : color.name}
              </span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {product.colors.map((c) => {
                const selected = color.name === c.name;
                return (
                  <button
                    key={c.name}
                    onClick={() => {
                      setColor(c);
                      setImg(c.image);
                    }}
                    aria-pressed={selected}
                    className={`inline-flex min-h-11 items-center gap-2.5 rounded-full border py-1.5 pl-2 pr-4 text-sm font-semibold transition-all active:scale-[0.98] ${
                      selected
                        ? 'border-royal bg-royal text-white shadow-md shadow-royal/25 dark:border-[#0c96fe] dark:bg-[#0c63e5]'
                        : 'border-line bg-white text-pine hover:border-royal/60 dark:border-[#2e3237] dark:bg-[#1d1f24] dark:text-[#f0f2ed] dark:hover:border-[#0c96fe]/60'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      style={swatchStyle(c)}
                      className={`h-7 w-7 shrink-0 rounded-full shadow-sm ${
                        selected
                          ? 'ring-2 ring-white'
                          : 'ring-1 ring-black/10 dark:ring-white/20'
                      }`}
                    />
                    {lang === 'bn' ? c.nameBn : c.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step rhythm: each option block gets the same generous gap
              (mt-6), so colour → size → quantity read as three calm
              steps instead of one dense block. */}
          <div className="mt-6">
            <p className="text-sm font-semibold text-pine dark:text-[#f0f2ed]">
              {t.size}{' '}
              <span className="font-normal text-muted dark:text-[#9aa0a6]">— {size}</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {product.sizes.map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  className={`min-h-11 min-w-12 rounded-full border px-4 text-sm font-semibold transition-all active:scale-[0.98] ${
                    size === s
                      ? 'border-royal bg-royal text-white shadow-md shadow-royal/25 dark:border-[#0c96fe] dark:bg-[#0c63e5]'
                      : 'border-line bg-white text-pine hover:border-royal/60 dark:border-[#2e3237] dark:bg-[#1d1f24] dark:text-[#f0f2ed] dark:hover:border-[#0c96fe]/60'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity + live total — divided off from the options by a
              hairline, so the "what will I pay" line has its own
              moment before the buttons. */}
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-5 dark:border-[#2e3237]">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-pine dark:text-[#f0f2ed]">{t.quantity}</span>
              <div className="flex items-center rounded-full border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]">
                <button
                  onClick={() => setQtyState(Math.max(1, qty - 1))}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center text-pine dark:text-[#f0f2ed]"
                  aria-label="Decrease"
                >
                  <Minus size={16} />
                </button>
                <span className="taka w-8 text-center font-bold text-pine dark:text-[#f0f2ed]">{qty}</span>
                <button
                  onClick={() => setQtyState(Math.min(MAX_QTY_PER_LINE, qty + 1))}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center text-pine dark:text-[#f0f2ed]"
                  aria-label="Increase"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
            {/* Live total — Apple: price updates as selections change. */}
            <p className="text-sm text-muted dark:text-[#9aa0a6]">
              {t.total}: <span className="taka text-base font-bold text-pine dark:text-[#f0f2ed]">{formatTaka(total)}</span>
            </p>
          </div>

          {/* Primary action — unmistakable: full-width orange with a
              soft lift shadow, and a tiny press-down so the tap feels
              answered. The secondary action stays a quiet royal
              outline; nothing else competes with Buy Now. */}
          <div ref={ctaRef} className="mt-6 flex flex-col gap-3">
            <button
              onClick={() => onBuyNow(product, color, size, qty)}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-accent px-6 text-base font-bold text-white shadow-md shadow-accent/25 transition-all hover:bg-accent-deep active:scale-[0.99]"
            >
              {t.buyNow}
            </button>
            <button
              onClick={() => {
                onAdd(product, color, size, qty);
                // Demo guard (visual echo of addToCart): a demo press
                // does NOTHING — not even the "Added" flip. Real
                // products show it exactly as before.
                if (!product.demo) {
                  setAdded(true);
                  setTimeout(() => setAdded(false), 1600);
                }
              }}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border-2 border-royal bg-white px-6 text-base font-bold text-royal transition-all hover:bg-royal-soft active:scale-[0.99] dark:border-[#0c96fe] dark:bg-transparent dark:text-[#0c96fe] dark:hover:bg-[#0c63e5]/20"
            >
              {added ? <Check size={18} /> : <ShoppingBag size={18} />}
              {added ? (lang === 'bn' ? 'কার্টে যোগ হয়েছে' : 'Added to cart') : t.addToCart}
            </button>
          </div>
          {demoNote === product.slug && (
            <p className="mt-3 text-sm font-semibold text-[#b45309] dark:text-[#fbbf24]">
              {lang === 'bn' ? 'এই পণ্যটি এখনো পাওয়া যাচ্ছে না' : 'Not available yet'}
            </p>
          )}

          {/* Trust — Amazon/Baymard: delivery cost and returns sit next
              to the button. Only real facts: charges from Settings, COD,
              and the returns policy link. Each row is two lines now —
              a semibold label the eye catches first, then the detail
              in muted text — so the delivery charges stop reading as
              one dense paragraph. */}
          <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]">
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-royal-soft text-royal dark:bg-[#0c63e5]/20 dark:text-[#0c96fe]">
                <Truck size={16} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-pine dark:text-[#f0f2ed]">{t.delivery}</p>
                <p className="mt-0.5 text-sm text-ink-soft dark:text-[#c9cdc4]">
                  {lang === 'bn'
                    ? `ঢাকার ভেতরে ${formatTaka(site.deliveryChargeInside)}, বাইরে ${formatTaka(site.deliveryChargeOutside)}`
                    : `${formatTaka(site.deliveryChargeInside)} inside Dhaka, ${formatTaka(site.deliveryChargeOutside)} outside`}
                  {site.freeDeliveryMin > 0 ? ` · ${formatTaka(site.freeDeliveryMin)}+ ${t.freeDeliveryTag}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 border-t border-line px-4 py-3 dark:border-[#2e3237]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-royal-soft text-royal dark:bg-[#0c63e5]/20 dark:text-[#0c96fe]">
                <Banknote size={16} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-pine dark:text-[#f0f2ed]">{t.cod}</p>
                <p className="mt-0.5 text-sm text-ink-soft dark:text-[#c9cdc4]">{t.payCODSub}</p>
              </div>
            </div>
            <a href="#/policy/returns" className="flex items-center gap-3 border-t border-line px-4 py-3 transition-colors hover:bg-stone dark:border-[#2e3237] dark:hover:bg-[#26292e]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-royal-soft text-royal dark:bg-[#0c63e5]/20 dark:text-[#0c96fe]">
                <RotateCcw size={16} />
              </span>
              <p className="text-sm font-semibold text-pine dark:text-[#f0f2ed]">{t.policy_returnsTitle}</p>
              <ChevronRight size={16} className="ml-auto shrink-0 text-muted dark:text-[#9aa0a6]" />
            </a>
          </div>
        </div>
      </div>

      {/* Details — FabriLife spec block below the buy box. One hairline
          only (the section's own top rule): the fabric line used to
          carry a second rule just below it, which read as clutter. */}
      <div className="mt-10 border-t border-line pt-8 dark:border-[#2e3237] md:mt-14">
        <h2 className="font-display text-2xl font-semibold text-pine dark:text-[#f0f2ed]">{t.productDetails}</h2>
        <p className="mt-3 max-w-3xl leading-relaxed text-ink-soft dark:text-[#c9cdc4]">
          {lang === 'bn' ? product.detailBn : product.detail}
        </p>
        <p className="mt-4 max-w-3xl text-sm text-ink-soft dark:text-[#c9cdc4]">
          <span className="font-semibold text-pine dark:text-[#f0f2ed]">{t.fabric}: </span>
          {lang === 'bn' ? product.fabricBn : product.fabric}
        </p>
      </div>

      {/* Related products — separated from Details by its own hairline,
          so the two sections stop running together. */}
      <div className="mt-10 border-t border-line pt-8 dark:border-[#2e3237] md:mt-14 md:pt-10">
        <h2 className="font-display text-2xl font-semibold text-pine dark:text-[#f0f2ed]">{t.youMayLike}</h2>
        <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {/* Related products — from the merged visible list, so demo
              fillers appear here too (their card buttons stay inert),
              and so do live admin products. */}
          {visibleProducts(site, live).filter((p) => p.id !== product.id)
            .slice(0, 4)
            .map((p) => (
              <ProductCard
                key={p.id}
                t={t}
                lang={lang}
                product={p}
                onAdd={(pp) => onAdd(pp, pp.colors[0], pp.sizes[0], 1)}
                added={false}
                demoNote={demoNote === p.slug}
                layout="shop"
                site={site}
              />
            ))}
        </div>
      </div>

      {/* Sticky mobile buy bar — Nike/Shopify: thumbnail + variant +
          price + Buy Now, only after the inline buttons scroll away.
          Real products only; demos keep their inert behaviour. */}
      {!product.demo && showStickyBar && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur dark:border-[#2e3237] dark:bg-[#1d1f24]/95 md:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
            <img src={img} alt="" className="h-11 w-11 shrink-0 rounded-lg bg-stone object-contain dark:bg-[#26292e]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-pine dark:text-[#f0f2ed]">
                {lang === 'bn' ? product.nameBn : product.name}
              </p>
              <p className="truncate text-xs text-muted dark:text-[#9aa0a6]">
                {lang === 'bn' ? color.nameBn : color.name} · {size} ·{' '}
                <span className="taka font-bold text-accent-deep">{formatTaka(product.price)}</span>
              </p>
            </div>
            <button
              onClick={() => onBuyNow(product, color, size, qty)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-accent px-5 text-sm font-bold text-white shadow-sm shadow-accent/25 transition-all hover:bg-accent-deep active:scale-[0.98]"
            >
              {t.buyNow}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- How to order / Contact ----------------
   Rebuilt 2026-11-29 (Jaber): the old 3-box grid is gone. Four
   numbered steps in one quiet row — orange number, one title, one
   short line each — on the deep-navy block, so it reads the same in
   light and dark mode. No card boxes, no clutter. The section is
   reached by scrollIntoView (see scrollToSection above), never by a
   hash change, so tapping the nav item cannot re-mount the page. */

function HowToOrder({ t, lang }: { t: Record<string, string>; lang: Lang }) {
  const nums = lang === 'bn' ? ['১', '২', '৩', '৪'] : ['1', '2', '3', '4'];
  const steps = [
    { n: nums[0], title: t.step1, text: t.step1Text },
    { n: nums[1], title: t.step2, text: t.step2Text },
    { n: nums[2], title: t.step3, text: t.step3Text },
    { n: nums[3], title: t.step4, text: t.step4Text },
  ];
  return (
    <section id="how" className="scroll-mt-20 bg-pine py-10 text-white md:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="font-display text-3xl font-semibold">{t.howTitle}</h2>
        <ol className="mt-8 grid gap-7 md:grid-cols-4 md:gap-5">
          {steps.map((s) => (
            <li key={s.n} className="border-t border-white/15 pt-5">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-accent font-display text-xl font-bold text-white">
                {s.n}
              </span>
              <h3 className="mt-4 text-base font-bold">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-white/75">{s.text}</p>
            </li>
          ))}
        </ol>
        <a
          href="#/shop"
          className="mt-9 inline-flex min-h-12 items-center rounded-full bg-accent px-7 text-sm font-bold text-white transition-colors hover:bg-accent-deep"
        >
          {t.shopNow}
        </a>
      </div>
    </section>
  );
}

function ContactSection({ t, lang, site }: { t: Record<string, string>; lang: Lang; site: SiteSettings }) {
  return (
    <section id="contact" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-6 md:py-16">
      <h2 className="font-display text-3xl font-semibold text-pine dark:text-[#f0f2ed]">{t.contactTitle}</h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <a href={`tel:${site.contactPhone.replace(/\s+/g, '')}`} className="rounded-2xl border border-line bg-white p-5 dark:border-[#2e3237] dark:bg-[#1d1f24]">
          <Phone size={20} className="text-royal dark:text-[#0c96fe]" />
          <p className="mt-3 font-semibold">{t.callUs}</p>
          <p className="taka mt-1 text-lg font-bold">{site.contactPhone}</p>
        </a>
        <a href={`mailto:${site.contactEmail}`} className="rounded-2xl border border-line bg-white p-5 dark:border-[#2e3237] dark:bg-[#1d1f24]">
          <Mail size={20} className="text-royal dark:text-[#0c96fe]" />
          <p className="mt-3 font-semibold">{t.emailUs}</p>
          <p className="mt-1 break-all font-bold">{site.contactEmail}</p>
        </a>
        {/* Facebook contact card — only when a real URL is set in Settings
            (same guard as the footer icons; never an empty href). */}
        {site.facebookUrl && (
          <a href={site.facebookUrl} target="_blank" rel="noreferrer" className="rounded-2xl border border-line bg-white p-5 dark:border-[#2e3237] dark:bg-[#1d1f24]">
            <Facebook size={20} className="text-royal dark:text-[#0c96fe]" />
            <p className="mt-3 font-semibold">{t.facebook}</p>
            <p className="mt-1 font-bold">facebook.com/neylilife</p>
          </a>
        )}
        <div className="rounded-2xl border border-line bg-white p-5 dark:border-[#2e3237] dark:bg-[#1d1f24]">
          <Truck size={20} className="text-royal dark:text-[#0c96fe]" />
          <p className="mt-3 font-semibold">{lang === 'bn' ? 'ঠিকানা' : 'Address'}</p>
          <p className="mt-1 font-bold">{site.shopAddress}</p>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Footer (mirrors the gateway footer) ---------------- */

/* WhatsApp icon — Jaber 2026-11-29 ~17:10: the footer WhatsApp icon must
   be EXACTLY WhatsApp's shape (speech bubble + phone handset + tail)
   but OUTLINE ONLY, matching the Mail/Phone lucide outline icons
   (same h-4 w-4 size, same stroke width, same colour). No filled
   WhatsApp logo, no green fill, no generic MessageCircle bubble.
   Verbatim copy of the SVG already applied to the gateway footer
   (fixed/src/App.tsx): the canonical WhatsApp mark (simple-icons path)
   split into two stroked paths — outer bubble contour + handset. Do NOT
   stroke the full filled path as-is; it would double-stroke the bubble
   ring. */
function WhatsAppOutlineIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.463 3.488A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347Z" />
    </svg>
  );
}

function Footer({ t, lang, site }: { t: Record<string, string>; lang: Lang; site: SiteSettings }) {
  // Newsletter subscribe — posts to the REAL Render endpoint
  // (POST /api/subscribe, subscribers table in the admin DB).
  // 10s timeout; inline success/error text — NEVER alert().
  const [subEmail, setSubEmail] = useState('');
  const [subState, setSubState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subState === 'busy') return;
    const email = subEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setSubState('error');
      return;
    }
    setSubState('busy');
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch(`${RENDER_ORIGIN}/api/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: 'shop-footer' }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error('subscribe_failed');
      setSubState('done');
      setSubEmail('');
    } catch {
      setSubState('error');
    } finally {
      window.clearTimeout(timer);
    }
  };
  return (
    <footer id="contact-footer" className="bg-[#1e3a5f] text-[#f0f2ed]">
      <div className="mx-auto max-w-6xl px-4 pb-6 pt-12 sm:px-6 md:pb-8 md:pt-16">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {/* Col 1: logo + tagline + shop link + customer service */}
          <div>
            {/* Footer logo: the REAL wordmark image (white + orange on the
                deep-navy footer), same as the gateway footer — never font
                text, on every page. */}
            <a href={GATEWAY_URL} className="inline-flex shrink-0 items-center whitespace-nowrap" aria-label="Neyli Life">
              <img src="./assets/aistudio/nylilife_for_dark_footer.svg" alt="Neyli Life" className="h-7 w-auto shrink-0" />
            </a>
            <p className="mt-4 text-sm leading-relaxed text-[#f0f2ed]/70">
              {lang === 'bn' ? site.brandTaglineBn : site.brandTagline}
            </p>
            <nav className="mt-5 space-y-2.5">
              <a href="#/shop" className="block text-sm text-[#f0f2ed]/70 transition-colors hover:text-[#f97316]">
                {t.shop}
              </a>
            </nav>
            <div className="mt-6 space-y-3 border-t border-white/10 pt-6">
              <h4 className="text-sm font-medium">{t.footerService}</h4>
              <div className="space-y-2.5 text-sm">
                <a
                  href={`tel:${site.contactPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-2 text-[#f0f2ed]/70 transition-colors hover:text-[#f97316]"
                >
                  <Phone className="h-4 w-4" />
                  <span className="font-mono tabular-nums">{site.contactPhone}</span>
                </a>
                <a
                  href={`mailto:${site.contactEmail}`}
                  className="flex items-center gap-2 text-[#f0f2ed]/70 transition-colors hover:text-[#f97316]"
                >
                  <Mail className="h-4 w-4" />
                  <span>{site.contactEmail}</span>
                </a>
                {/* WhatsApp — CONTACT ONLY (Jaber): a help/inquiry link in
                    Customer Service, never an order button. The number comes
                    from admin Settings; the prefilled text is a generic
                    inquiry, never an order. No floating WhatsApp button
                    anywhere on the shop. */}
                <a
                  href={`https://wa.me/${site.whatsappNumber}?text=${encodeURIComponent(
                    lang === 'bn'
                      ? 'আসসালামু আলাইকুম, Neyli Life সম্পর্কে জানতে চাই।'
                      : 'Hello, I would like to know more about Neyli Life.',
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-[#f0f2ed]/70 transition-colors hover:text-[#f97316]"
                >
                  <WhatsAppOutlineIcon className="h-4 w-4" />
                  <span>{t.footerWhatsappUs}</span>
                </a>
                <p className="text-xs leading-relaxed text-[#f0f2ed]/70">{site.shopAddress}</p>
              </div>
            </div>
          </div>

          {/* Col 2: subscribe (real backend) */}
          <div>
            <h3 className="text-base font-medium">{t.footerDiscountTitle}</h3>
            <p className="mt-2 text-sm text-[#f0f2ed]/70">{t.footerDiscountSub}</p>
            <form onSubmit={handleSubscribe} className="mt-4">
              <div className="flex flex-col gap-2">
                <input
                  type="email"
                  value={subEmail}
                  onChange={(e) => {
                    setSubEmail(e.target.value);
                    if (subState !== 'idle') setSubState('idle');
                  }}
                  placeholder={t.footerSubscribePlaceholder}
                  aria-label={t.footerSubscribePlaceholder}
                  disabled={subState === 'busy'}
                  className="min-w-0 flex-1 rounded-md border border-white/20 bg-transparent px-4 py-2.5 text-sm text-[#f0f2ed] placeholder:text-[#f0f2ed]/50 focus:border-[#f97316] focus:outline-none disabled:opacity-60"
                  required
                />
                <button
                  type="submit"
                  disabled={subState === 'busy'}
                  className="shrink-0 cursor-pointer rounded-md bg-[#ea580c] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#f97316] disabled:opacity-60"
                >
                  {subState === 'busy' ? t.footerSubscribing : t.footerSubscribe}
                </button>
              </div>
              {subState === 'done' && (
                <p className="mt-2 text-xs font-semibold text-[#4ade80]">{t.footerSubscribeSuccess}</p>
              )}
              {subState === 'error' && (
                <p className="mt-2 text-xs font-semibold text-[#f87171]">{t.footerSubscribeError}</p>
              )}
            </form>
            <p className="mt-5 border-t border-white/10 pt-4 text-xs leading-relaxed text-[#f0f2ed]/60">
              {/* Each phrase stays whole (live check, 2026-11-29): the line
                  used to break mid-phrase and leave "ডেলিভারি" alone on
                  the second line — now it breaks only at the "·". */}
              <span className="whitespace-nowrap">{t.trustDelivery}</span>
              {' · '}
              <span className="whitespace-nowrap">
                {lang === 'bn'
                  ? `${formatTaka(site.freeDeliveryMin)}-র উপরে ফ্রি ডেলিভারি`
                  : `Free delivery over ${formatTaka(site.freeDeliveryMin)}`}
              </span>
            </p>
          </div>

          {/* Col 3: follow us — round icons — + payment methods */}
          <div>
            <h3 className="text-base font-medium">{t.footerFollow}</h3>
            {/* Follow Us — Facebook, Instagram, TikTok, YouTube, X, Threads.
                The URLs come from admin Settings; EVERY icon shows ONLY
                when a real URL is set there — never a guessed handle and
                never an empty href (Batch A/B removed the hardcoded
                fallbacks, so an unset URL renders no icon at all). */}
            <div className="mt-4 flex flex-wrap gap-3">
              {site.facebookUrl && (
                <a
                  href={site.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
                >
                  <Facebook className="h-5 w-5 text-[#f0f2ed]/70" />
                </a>
              )}
              {site.instagramUrl && (
                <a
                  href={site.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
                >
                  <Instagram className="h-5 w-5 text-[#f0f2ed]/70" />
                </a>
              )}
              {site.tiktokUrl && (
                <a
                  href={site.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="TikTok"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
                >
                  {/* TikTok brand mark (simple-icons path); lucide has no TikTok icon. */}
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-5 w-5 text-[#f0f2ed]/70">
                    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
                  </svg>
                </a>
              )}
              {site.youtubeUrl && (
                <a
                  href={site.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
                >
                  <Youtube className="h-5 w-5 text-[#f0f2ed]/70" />
                </a>
              )}
              {site.twitterUrl && (
                <a
                  href={site.twitterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="X (Twitter)"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
                >
                  {/* X brand mark (simple-icons path); lucide has no X logo. */}
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-5 w-5 text-[#f0f2ed]/70">
                    <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
                  </svg>
                </a>
              )}
              {site.threadsUrl && (
                <a
                  href={site.threadsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Threads"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
                >
                  {/* Threads — lucide AtSign (@); lucide has no Threads mark. */}
                  <AtSign className="h-5 w-5 text-[#f0f2ed]/70" />
                </a>
              )}
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#f0f2ed]/60">{t.footerFollowSub}</p>
            <div className="mt-6 border-t border-white/10 pt-5">
              <h4 className="text-sm font-medium">{t.footerPayment}</h4>
              <div className="mt-3 flex flex-wrap gap-2">
                {['COD', 'bKash', 'Nagad'].map((m) => (
                  <span key={m} className="bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#f0f2ed]/70">
                    {m}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Col 4: help — real links only. Track order + policies live
              on THIS shop now (#/track-order, #/policy/<slug>): the old
              Render links 302'd to /secure-admin (Render is admin-only),
              so every footer link landed on staff sign-in. */}
          <div>
            <h3 className="text-base font-medium">{t.footerHelp}</h3>
            <nav className="mt-4 space-y-2.5">
              <a href="#/track-order" className="block text-sm text-[#f0f2ed]/70 transition-colors hover:text-[#f97316]">
                {t.footerTrackOrder}
              </a>
              <a href="#/policy/shipping" className="block text-sm text-[#f0f2ed]/70 transition-colors hover:text-[#f97316]">
                {t.footerShippingPolicy}
              </a>
              <a href="#/policy/returns" className="block text-sm text-[#f0f2ed]/70 transition-colors hover:text-[#f97316]">
                {t.footerReturnsPolicy}
              </a>
              <a href="#/policy/privacy" className="block text-sm text-[#f0f2ed]/70 transition-colors hover:text-[#f97316]">
                {t.footerPrivacyPolicy}
              </a>
              <a href="#/policy/contact" className="block text-sm text-[#f0f2ed]/70 transition-colors hover:text-[#f97316]">
                {t.footerContactUs}
              </a>
            </nav>
            <p className="mt-6 flex items-center gap-2 border-t border-white/10 pt-5 text-xs text-[#f0f2ed]/60">
              <span className="font-bold text-[#f97316]">✓</span>
              <span>{t.footerSecurePayment}</span>
            </p>
          </div>
        </div>

        {/* Bottom bar: copyright + language — tight, no big gap below (Jaber) */}
        <div className="mt-8 border-t border-white/10 pt-4">
          <div className="flex flex-col items-center justify-between gap-3 md:flex-row">
            <p className="text-sm text-[#f0f2ed]/60">{t.footerRights}</p>
            <p className="text-xs text-[#f0f2ed]/60">
              {t.footerLang}: <span className="text-[#f97316]">{lang === 'bn' ? 'বাংলা' : 'English'}</span>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ---------------- Cart drawer ---------------- */
/* Cart editing only — NO WhatsApp / Messenger ordering. Checkout opens
   from here as its own view (#/checkout). */

function CartDrawer({
  open,
  onClose,
  t,
  lang,
  cart,
  setQty,
  subtotal,
  delivery,
  setDelivery,
  deliveryFee,
  freeDelivery,
  total,
  site,
  onCheckout,
}: {
  open: boolean;
  onClose: () => void;
  t: Record<string, string>;
  lang: Lang;
  cart: CartItem[];
  setQty: (slug: string, color: string, size: string, qty: number) => void;
  subtotal: number;
  delivery: 'inside' | 'outside';
  setDelivery: (d: 'inside' | 'outside') => void;
  deliveryFee: number;
  freeDelivery: boolean;
  total: number;
  site: SiteSettings;
  onCheckout: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <button aria-label="Close cart" onClick={onClose} className="absolute inset-0 bg-black/50" />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-stone shadow-xl dark:bg-[#161a1d]">
        <div className="flex items-center justify-between border-b border-line px-5 py-4 dark:border-[#2e3237]">
          <h2 className="font-display text-2xl font-semibold text-pine dark:text-[#f0f2ed]">{t.yourCart}</h2>
          <button onClick={onClose} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-stone-dark dark:hover:bg-[#26292e]" aria-label="Close">
            <X size={22} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {cart.length === 0 ? (
            <p className="py-10 text-center text-muted dark:text-[#9aa0a6]">{t.emptyCart}</p>
          ) : (
            <ul className="space-y-4">
              {cart.map((i) => (
                <li key={i.slug + i.color + i.size} className="flex gap-3 rounded-xl border border-line bg-white p-3 dark:border-[#2e3237] dark:bg-[#1d1f24]">
                  <img src={i.image} alt={i.name} className="h-20 w-20 shrink-0 rounded-lg bg-stone object-contain dark:bg-[#26292e]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-snug">{lang === 'bn' ? i.nameBn : i.name}</p>
                    <p className="mt-0.5 text-xs text-muted dark:text-[#9aa0a6]">
                      {lang === 'bn' ? i.colorBn : i.color} · {i.size}
                    </p>
                    <p className="taka mt-1 font-bold">{formatTaka(i.price)}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex items-center rounded-full border border-line dark:border-[#2e3237]">
                        <button
                          onClick={() => setQty(i.slug, i.color, i.size, i.qty - 1)}
                          className="inline-flex min-h-9 min-w-9 items-center justify-center"
                          aria-label="Decrease"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-7 text-center text-sm font-bold">{i.qty}</span>
                        <button
                          onClick={() => setQty(i.slug, i.color, i.size, i.qty + 1)}
                          className="inline-flex min-h-9 min-w-9 items-center justify-center"
                          aria-label="Increase"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <button
                        onClick={() => setQty(i.slug, i.color, i.size, 0)}
                        className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400"
                      >
                        <Trash2 size={14} /> {t.remove}
                      </button>
                    </div>
                  </div>
                  <p className="taka text-sm font-bold">{formatTaka(i.price * i.qty)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
        {cart.length > 0 && (
          <div className="border-t border-line bg-white px-5 py-4 dark:border-[#2e3237] dark:bg-[#1d1f24]">
            <p className="text-sm font-semibold">{t.delivery}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                onClick={() => setDelivery('inside')}
                className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${delivery === 'inside' ? 'border-royal bg-royal-soft dark:border-[#0c96fe] dark:bg-[#0c63e5]/20' : 'border-line dark:border-[#2e3237]'}`}
              >
                {t.deliveryInside} — {formatTaka(site.deliveryChargeInside)}
              </button>
              <button
                onClick={() => setDelivery('outside')}
                className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${delivery === 'outside' ? 'border-royal bg-royal-soft dark:border-[#0c96fe] dark:bg-[#0c63e5]/20' : 'border-line dark:border-[#2e3237]'}`}
              >
                {t.deliveryOutside} — {formatTaka(site.deliveryChargeOutside)}
              </button>
            </div>
            {freeDelivery && (
              <p className="mt-2 text-xs font-semibold text-[#15803d] dark:text-[#86efac]">
                ✓ {t.freeDeliveryApplied} ({formatTaka(site.freeDeliveryMin)}+)
              </p>
            )}
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt>{t.subtotal}</dt>
                <dd className="taka font-bold">{formatTaka(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>{t.delivery}</dt>
                <dd className="taka font-bold">{freeDelivery ? '৳০' : formatTaka(deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-base dark:border-[#2e3237]">
                <dt className="font-bold">{t.total}</dt>
                <dd className="taka font-bold text-accent-deep">{formatTaka(total)}</dd>
              </div>
            </dl>
            <button
              onClick={onCheckout}
              className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-accent font-semibold text-white hover:bg-accent-deep"
            >
              <ShoppingBag size={18} /> {t.checkoutBtn}
            </button>
            <p className="mt-3 text-center text-xs text-muted dark:text-[#9aa0a6]">{t.noCard}</p>
          </div>
        )}
        {cart.length === 0 && (
          <div className="border-t border-line bg-white px-5 py-4 dark:border-[#2e3237] dark:bg-[#1d1f24]">
            <button
              onClick={() => {
                onClose();
                go('shop');
              }}
              className="flex min-h-12 w-full items-center justify-center rounded-full bg-royal font-semibold text-white"
            >
              {t.continueShopping}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

/* ---------------- Own checkout ---------------- */
// Bengali-first checkout form. Posts ONLY to the website's own API
// (POST https://nelly-life.onrender.com/api/orders) — never WhatsApp.
// IDs are resolved at runtime (checkoutApi.ts): if any cart item has no
// match in the admin, the order is blocked with a clear Bengali message.

function CheckoutView({
  t,
  lang,
  cart,
  site,
  delivery,
  setDelivery,
  subtotal,
  deliveryFee,
  freeDelivery,
  total,
  onOrderPlaced,
}: {
  t: Record<string, string>;
  lang: Lang;
  cart: CartItem[];
  site: SiteSettings;
  delivery: 'inside' | 'outside';
  setDelivery: (d: 'inside' | 'outside') => void;
  subtotal: number;
  deliveryFee: number;
  freeDelivery: boolean;
  total: number;
  onOrderPlaced: () => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [payment, setPayment] = useState<'COD' | 'BKASH' | 'NAGAD'>('COD');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [missing, setMissing] = useState<MissingItem[]>([]);
  const [busy, setBusy] = useState<'idle' | 'resolving' | 'placing'>('idle');
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  // Shop-side total at submit time (P2-19): the cart is cleared on
  // success, so the estimate must be captured before placeOrder.
  const [submittedTotal, setSubmittedTotal] = useState<number | null>(null);

  // The payment number shown comes from admin Settings — and ONLY when it
  // is a real number. Live settings today hold the "01XXXXXXXXX"
  // placeholder, so no number is shown until Jaber sets the real one.
  const payNumberFor = (m: 'COD' | 'BKASH' | 'NAGAD') =>
    m === 'BKASH' ? site.bkashNumber : m === 'NAGAD' ? site.nagadNumber : '';
  const payNumber = payNumberFor(payment);
  const payInstructions =
    payment === 'BKASH' ? site.bkashInstructions : payment === 'NAGAD' ? site.nagadInstructions : '';

  // Payment enable flags (M-P2-1; admin Settings — being added by the fix
  // coordinator). A missing flag means ENABLED, so these guards work
  // before and after the flags land in SiteSettings.
  const payFlags = site as unknown as { codEnabled?: boolean; bkashEnabled?: boolean; nagadEnabled?: boolean };
  const isPaymentEnabled = (m: 'COD' | 'BKASH' | 'NAGAD') =>
    m === 'COD' ? payFlags.codEnabled !== false : m === 'BKASH' ? payFlags.bkashEnabled !== false : payFlags.nagadEnabled !== false;
  const anyPaymentEnabled = isPaymentEnabled('COD') || isPaymentEnabled('BKASH') || isPaymentEnabled('NAGAD');
  const showPayment = (m: 'COD' | 'BKASH' | 'NAGAD') => (anyPaymentEnabled ? isPaymentEnabled(m) : m === 'COD');
  // If the selected method was switched off in Settings, move to the
  // first enabled one (COD is the default, so this only fires when an
  // admin actually turns a method off).
  useEffect(() => {
    if (anyPaymentEnabled && !isPaymentEnabled(payment)) {
      const first = (['COD', 'BKASH', 'NAGAD'] as const).find(isPaymentEnabled);
      if (first) setPayment(first);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payFlags.codEnabled, payFlags.bkashEnabled, payFlags.nagadEnabled]);

  // Server errors arrive in English (H-P2-3) — map the known ones to the
  // Bengali strings the customer already sees; anything unknown falls
  // back to the generic order-failed message, never a raw server string.
  const mapOrderError = (err: unknown): string => {
    if (err instanceof Error) {
      if (err.name === 'AbortError' || /failed to fetch|network ?error|network request failed/i.test(err.message)) {
        return t.errNetwork;
      }
      const m = err.message.toLowerCase();
      if (m.includes('valid customer name')) return t.errName;
      if (m.includes('valid mobile')) return t.errPhone;
      if (m.includes('complete delivery address')) return t.errAddress;
      if (m.includes('delivery district')) return t.errDistrict;
      if (m.includes('cart is empty')) return t.errEmptyCart;
    }
    return t.errOrderFailed;
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMissing([]);
    if (busy !== 'idle') return;
    if (cart.length === 0) {
      setError(t.errEmptyCart);
      return;
    }
    if (name.trim().length < 2) {
      setError(t.errName);
      return;
    }
    // Bangladeshi mobile: 01XXXXXXXXX, or 8801XXXXXXXXX (P3-5).
    const phoneDigits = phone.replace(/\D/g, '');
    if (!/^(?:880)?01[3-9]\d{8}$/.test(phoneDigits)) {
      setError(t.errPhone);
      return;
    }
    if (address.trim().length < 5) {
      setError(t.errAddress);
      return;
    }
    // District is required for BOTH zones now (P2-14): the server decides
    // the fee from the district string, and Dhaka orders need the area too.
    if (!district.trim()) {
      setError(t.errDistrict);
      return;
    }
    // No destination number, no bKash/Nagad order (P1-16) — belt and
    // braces behind the disabled buttons below.
    if (payment !== 'COD' && !payNumberFor(payment)) {
      setError(t.paymentNumberNotSet);
      return;
    }
    if (payment !== 'COD' && (!senderNumber.trim() || !transactionId.trim())) {
      setError(t.errPaymentDetails);
      return;
    }

    // 1) Resolve admin product/variant IDs at runtime — never fake IDs.
    setBusy('resolving');
    const { items, missing: miss } = await resolveCartItems(cart);
    if (miss.length > 0) {
      setMissing(miss);
      setBusy('idle');
      return;
    }

    // 2) Place the order on the website's own API.
    setBusy('placing');
    setSubmittedTotal(total);
    try {
      // The server decides Inside/Outside from the district string, so
      // send 'Inside Dhaka (<district>)' or 'Outside Dhaka (<district>)'
      // — the district is collected for both zones now (P2-14).
      const districtValue = delivery === 'inside' ? `Inside Dhaka (${district.trim()})` : `Outside Dhaka (${district.trim()})`;
      const order = await placeOrder({
        customerName: name.trim(),
        customerPhone: phone.trim(),
        deliveryAddress: address.trim(),
        district: districtValue,
        paymentMethod: payment,
        senderNumber: payment === 'COD' ? undefined : senderNumber.trim(),
        transactionId: payment === 'COD' ? undefined : transactionId.trim(),
        orderNotes: notes.trim() || undefined,
        items,
      });
      // The confirmation below shows the SERVER's numbers (authoritative);
      // the shop-side total above is only an estimate while the server
      // does not apply the free-delivery threshold.
      setPlaced(order);
      onOrderPlaced();
      // Stash the checkout phone for Track Order (H-P2-9): the Track Order
      // page prefills it from here — never in the URL. Key shared with
      // TrackOrderPage: 'neyli-track-phone'.
      try {
        sessionStorage.setItem('neyli-track-phone', phone.trim());
      } catch {
        /* Private mode — Track Order will just ask for the number. */
      }
      // Best-effort: fetch the public receipt for the confirmation view.
      // The server requires the registered phone (P1-2) — without it the
      // call 404s and simply returns null.
      fetchConfirmation(order.orderCode, phone.trim()).catch(() => null);
    } catch (err) {
      setError(mapOrderError(err));
    } finally {
      setBusy('idle');
    }
  }

  if (placed) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#dcfce7] text-[#15803d] dark:bg-[#14532d] dark:text-[#86efac]">
          <Check size={32} />
        </span>
        <h1 className="font-display mt-5 text-3xl font-semibold text-pine dark:text-[#f0f2ed]">{t.orderSuccess}</h1>
        <p className="mt-2 text-muted dark:text-[#9aa0a6]">{t.orderSuccessSub}</p>
        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-line bg-white p-6 text-left dark:border-[#2e3237] dark:bg-[#1d1f24]">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted dark:text-[#9aa0a6]">{t.orderCodeLabel}</dt>
              <dd className="font-mono font-bold">{placed.orderCode}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted dark:text-[#9aa0a6]">{t.subtotal}</dt>
              <dd className="taka font-bold">{formatTaka(placed.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted dark:text-[#9aa0a6]">{t.deliveryFee}</dt>
              <dd className="taka font-bold">{formatTaka(placed.deliveryCharge)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-line pt-2 text-base dark:border-[#2e3237]">
              <dt className="font-bold">{t.orderTotalLabel}</dt>
              <dd className="taka font-bold text-accent-deep">{formatTaka(placed.totalAmount)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted dark:text-[#9aa0a6]">{t.paymentMethod}</dt>
              <dd className="font-semibold">
                {placed.paymentMethod === 'BKASH' ? t.payBkash : placed.paymentMethod === 'NAGAD' ? t.payNagad : t.payCOD}
              </dd>
            </div>
          </dl>
          {/* bKash/Nagad orders wait for payment verification (H-P2-8) —
              the customer must know the order is not confirmed yet. */}
          {placed.paymentStatus === 'PENDING_VERIFICATION' && (
            <p className="mt-3 text-xs font-semibold leading-relaxed text-[#b45309] dark:text-[#fbbf24]">
              {lang === 'bn'
                ? 'bKash/Nagad পেমেন্ট যাচাই চলছে — নিশ্চিত হলে অর্ডারটি প্রসেস করা হবে।'
                : 'Your bKash/Nagad payment is being verified — your order will be processed once confirmed.'}
            </p>
          )}
          {/* The server reprices at confirmation (P2-19) — say so when its
              total differs from the estimate shown at submit time. */}
          {submittedTotal !== null && submittedTotal !== placed.totalAmount && (
            <p className="mt-3 text-xs leading-relaxed text-muted dark:text-[#9aa0a6]">
              {lang === 'bn'
                ? `দাম আপডেট হয়েছে — অর্ডারের সময় মোট ছিল ${formatTaka(submittedTotal)}, সার্ভারের হিসাবে এখন ${formatTaka(placed.totalAmount)}।`
                : `Price updated — the total was ${formatTaka(submittedTotal)} when you ordered; the server total is ${formatTaka(placed.totalAmount)}.`}
            </p>
          )}
          <p className="mt-4 text-xs leading-relaxed text-muted dark:text-[#9aa0a6]">{t.trackOrderHint}</p>
        </div>
        {/* Track order lives on this shop now (#/track-order) — the
            confirmation used to tell customers to keep the code with
            nowhere to use it (the footer link went to Render and
            302'd to staff sign-in). The code rides along pre-filled. */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => go(`track-order?code=${encodeURIComponent(placed.orderCode)}`)}
            className="inline-flex min-h-12 items-center rounded-full bg-royal px-8 font-semibold text-white"
          >
            {t.footerTrackOrder}
          </button>
          <button
            onClick={() => go('shop')}
            className="inline-flex min-h-12 items-center rounded-full border border-line bg-white px-8 font-semibold text-pine dark:border-[#2e3237] dark:bg-[#1d1f24] dark:text-[#f0f2ed]"
          >
            {t.backToShopBtn}
          </button>
        </div>
      </section>
    );
  }

  if (cart.length === 0) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <p className="text-lg font-semibold">{t.emptyCart}</p>
        <button
          onClick={() => go('shop')}
          className="mt-6 inline-flex min-h-12 items-center rounded-full bg-royal px-8 font-semibold text-white"
        >
          {t.continueShopping}
        </button>
      </section>
    );
  }

  // Missing items, grouped by reason (P1-17 / H-P2-1): a network failure
  // is NOT "not in admin", and a gone colour/size is not a missing
  // product — each group gets its own honest message. Anything that is
  // neither unreachable nor an option problem falls in the "gone" group.
  const missingUnreachable = missing.filter((m) => m.reason === 'unreachable');
  const missingOption = missing.filter((m) => m.reason === 'color-not-in-admin' || m.reason === 'size-not-in-admin');
  const missingGone = missing.filter(
    (m) => m.reason !== 'unreachable' && m.reason !== 'color-not-in-admin' && m.reason !== 'size-not-in-admin',
  );

  const inputCls =
    'min-h-12 w-full rounded-lg border border-line bg-white px-4 text-sm outline-none focus:border-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:focus:border-[#0c96fe]';

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-12">
      <button onClick={() => go('shop')} className="inline-flex min-h-11 items-center gap-1 font-semibold text-pine dark:text-[#f0f2ed]">
        ← {t.backToShop}
      </button>
      <h1 className="font-display mt-3 text-3xl font-semibold text-pine dark:text-[#f0f2ed] sm:text-4xl">{t.checkoutTitle}</h1>
      <p className="mt-2 text-muted dark:text-[#9aa0a6]">{t.checkoutSub}</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="co-name" className="text-sm font-semibold">{t.fullName}</label>
            <input id="co-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.fullNamePh} className={`${inputCls} mt-2`} autoComplete="name" />
          </div>
          <div>
            <label htmlFor="co-phone" className="text-sm font-semibold">{t.phone}</label>
            <input id="co-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.phonePh} inputMode="tel" className={`${inputCls} mt-2`} autoComplete="tel" />
          </div>
          <div>
            <label htmlFor="co-address" className="text-sm font-semibold">{t.addressLabel}</label>
            <textarea id="co-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t.addressPh} rows={3} className={`${inputCls} mt-2 py-3`} />
          </div>
          <div>
            <p className="text-sm font-semibold">{t.deliveryZone}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDelivery('inside')}
                className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${delivery === 'inside' ? 'border-royal bg-royal-soft dark:border-[#0c96fe] dark:bg-[#0c63e5]/20' : 'border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]'}`}
              >
                {t.insideDhaka} — {formatTaka(site.deliveryChargeInside)}
              </button>
              <button
                type="button"
                onClick={() => setDelivery('outside')}
                className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${delivery === 'outside' ? 'border-royal bg-royal-soft dark:border-[#0c96fe] dark:bg-[#0c63e5]/20' : 'border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]'}`}
              >
                {t.outsideDhaka} — {formatTaka(site.deliveryChargeOutside)}
              </button>
            </div>
          </div>
          {/* District — always shown and required, for BOTH zones (P2-14). */}
          <div>
            <label htmlFor="co-district" className="text-sm font-semibold">{t.districtLabel}</label>
            <input id="co-district" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder={t.districtPh} className={`${inputCls} mt-2`} />
          </div>
          <div>
            <p className="text-sm font-semibold">{t.paymentMethod}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {(
                [
                  { key: 'COD', label: t.payCOD, sub: t.payCODSub },
                  { key: 'BKASH', label: t.payBkash, sub: '' },
                  { key: 'NAGAD', label: t.payNagad, sub: '' },
                ] as const
              )
                .filter((m) => showPayment(m.key))
                .map((m) => {
                  // bKash/Nagad with no destination number set in Settings
                  // cannot be ordered (P1-16) — the option stays disabled
                  // until Jaber sets the real number.
                  const noNumber = m.key !== 'COD' && !payNumberFor(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      disabled={noNumber}
                      onClick={() => setPayment(m.key)}
                      className={`min-h-12 rounded-xl border px-3 py-2 text-left text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                        payment === m.key
                          ? 'border-royal bg-royal-soft dark:border-[#0c96fe] dark:bg-[#0c63e5]/20'
                          : 'border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]'
                      }`}
                    >
                      {m.label}
                      {m.sub && <span className="mt-0.5 block text-xs font-normal text-muted dark:text-[#9aa0a6]">{m.sub}</span>}
                    </button>
                  );
                })}
            </div>
            {((showPayment('BKASH') && !payNumberFor('BKASH')) || (showPayment('NAGAD') && !payNumberFor('NAGAD'))) && (
              <p className="mt-2 text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">{t.paymentNumberNotSet}</p>
            )}
            {payment !== 'COD' && (
              <div className="mt-3 rounded-xl border border-line bg-white p-4 dark:border-[#2e3237] dark:bg-[#1d1f24]">
                {payNumber ? (
                  <p className="text-sm">
                    <span className="font-semibold">{payment === 'BKASH' ? 'bKash' : 'Nagad'}: </span>
                    <span className="taka font-mono font-bold">{payNumber}</span>
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-[#b45309] dark:text-[#fbbf24]">{t.paymentNumberNotSet}</p>
                )}
                {payInstructions && <p className="mt-1 text-xs leading-relaxed text-muted dark:text-[#9aa0a6]">{payInstructions}</p>}
                <div className="mt-3 space-y-3">
                  <div>
                    <label htmlFor="co-sender" className="text-sm font-semibold">{t.senderNumber}</label>
                    <input id="co-sender" value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} placeholder={t.senderNumberPh} inputMode="tel" className={`${inputCls} mt-1.5`} />
                  </div>
                  <div>
                    <label htmlFor="co-trx" className="text-sm font-semibold">{t.transactionId}</label>
                    <input id="co-trx" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} placeholder={t.transactionIdPh} className={`${inputCls} mt-1.5`} />
                  </div>
                </div>
              </div>
            )}
          </div>
          <div>
            <label htmlFor="co-notes" className="text-sm font-semibold">{t.orderNotes}</label>
            <textarea id="co-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t.orderNotesPh} rows={2} className={`${inputCls} mt-2 py-3`} />
          </div>

          {missingUnreachable.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40" role="alert">
              <p className="font-semibold text-red-800 dark:text-red-300">
                {lang === 'bn' ? 'সার্ভারের সাথে যোগাযোগ হচ্ছে না' : 'Could not reach the server'}
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700 dark:text-red-200">
                {missingUnreachable.map((m) => (
                  <li key={m.slug}>{lang === 'bn' ? cart.find((c) => c.slug === m.slug)?.nameBn ?? m.name : m.name}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-red-700 dark:text-red-200">
                {lang === 'bn'
                  ? 'সার্ভারটি হয়তো জেগে উঠছে — কিছুক্ষণ পর আবার চেষ্টা করুন।'
                  : 'The server may be waking up — please try again in a moment.'}
              </p>
            </div>
          )}
          {missingOption.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40" role="alert">
              <p className="font-semibold text-red-800 dark:text-red-300">
                {lang === 'bn' ? 'এই অপশনটি আর পাওয়া যাচ্ছে না' : 'This option is no longer available'}
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700 dark:text-red-200">
                {missingOption.map((m) => (
                  <li key={m.slug}>{lang === 'bn' ? cart.find((c) => c.slug === m.slug)?.nameBn ?? m.name : m.name}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-red-700 dark:text-red-200">
                {lang === 'bn' ? 'অন্য রঙ বা সাইজ বেছে নিন।' : 'Please choose another colour or size.'}
              </p>
            </div>
          )}
          {missingGone.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40" role="alert">
              <p className="font-semibold text-red-800 dark:text-red-300">{t.productNotInAdminTitle}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700 dark:text-red-200">
                {missingGone.map((m) => (
                  <li key={m.slug}>{lang === 'bn' ? cart.find((c) => c.slug === m.slug)?.nameBn ?? m.name : m.name}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-red-700 dark:text-red-200">{t.productNotInAdmin}</p>
            </div>
          )}
          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300" role="alert">
              {error}
            </p>
          )}
          {busy === 'resolving' && (
            <p className="text-sm text-muted dark:text-[#9aa0a6]">{t.resolvingProducts} {t.serverWaking}</p>
          )}
          <button
            type="submit"
            disabled={busy !== 'idle'}
            className="flex min-h-13 w-full items-center justify-center rounded-full bg-accent px-6 py-3.5 font-semibold text-white hover:bg-accent-deep disabled:opacity-60"
          >
            {busy === 'idle' ? `${t.placeOrder} · ${formatTaka(total)}` : busy === 'resolving' ? t.resolvingProducts : t.placingOrder}
          </button>
        </form>

        {/* Order summary */}
        <aside className="h-fit rounded-2xl border border-line bg-white p-5 dark:border-[#2e3237] dark:bg-[#1d1f24] lg:sticky lg:top-24">
          <h2 className="font-semibold">{t.orderSummary}</h2>
          <ul className="mt-4 space-y-3">
            {cart.map((i) => (
              <li key={i.slug + i.color + i.size} className="flex items-center gap-3">
                <img src={i.image} alt={i.name} className="h-14 w-14 shrink-0 rounded-lg bg-stone object-contain dark:bg-[#26292e]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{lang === 'bn' ? i.nameBn : i.name}</p>
                  <p className="text-xs text-muted dark:text-[#9aa0a6]">
                    {lang === 'bn' ? i.colorBn : i.color} · {i.size} × {i.qty}
                  </p>
                </div>
                <p className="taka text-sm font-bold">{formatTaka(i.price * i.qty)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-5 space-y-1.5 border-t border-line pt-4 text-sm dark:border-[#2e3237]">
            <div className="flex justify-between">
              <dt>{t.subtotal}</dt>
              <dd className="taka font-bold">{formatTaka(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>{t.deliveryFee}</dt>
              <dd className="taka font-bold">{freeDelivery ? '৳০' : formatTaka(deliveryFee)}</dd>
            </div>
            {freeDelivery && (
              <p className="text-xs font-semibold text-[#15803d] dark:text-[#86efac]">✓ {t.freeDeliveryApplied}</p>
            )}
            <div className="flex justify-between border-t border-line pt-2 text-base dark:border-[#2e3237]">
              <dt className="font-bold">{t.total}</dt>
              <dd className="taka font-bold text-accent-deep">{formatTaka(total)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted dark:text-[#9aa0a6]">{t.noCard}</p>
        </aside>
      </div>
    </section>
  );
}
