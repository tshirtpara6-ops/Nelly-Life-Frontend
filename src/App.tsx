import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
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
  categoryBnFor,
  formatTaka,
  PRODUCTS,
  isDemoFiller,
  isDemoFillerSlug,
  visibleProducts,
  type Audience,
  type Product,
  type ProductColor,
} from './data/products';
import { DEMO_HERO_BANNER } from './data/demoProducts';
import {
  deliveryFeeFor,
  freeDeliveryActive,
  gatewayUrl,
  orderShipsFree,
  RENDER_ORIGIN,
  useSiteSettings,
  type SiteSettings,
} from './siteSettings';
import { useTheme } from './useTheme';
import { applyPageSeo, seoForRoute } from './lib/seo';
import { MAX_QTY_PER_LINE, type CartItem } from './lib/cart';
import { parseHash, go, type Route } from './lib/routing';
import { ProductCard } from './lib/productUi';
import { quickAddVariant, sizeAvailableFor } from './lib/availability';
import { sizedImage } from './lib/cloudinary';

const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage').then((m) => ({ default: m.TrackOrderPage })),
);
const PolicyPage = lazy(() =>
  import('./pages/PolicyPage').then((m) => ({ default: m.PolicyPage })),
);
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const CheckoutView = lazy(() => import('./pages/CheckoutView'));

// Minimal route-loading placeholder (brand-neutral spinner, no text):
// shows only while a lazy route chunk downloads, then disappears.
const ROUTE_FALLBACK = (
  <div className="mx-auto flex max-w-3xl justify-center px-4 py-24" aria-busy="true">
    <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-royal" />
  </div>
);
import { useLiveProducts, type LiveCatalogue } from './liveProducts';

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

export default function App() {
  // Language persists across visits (P3-6, admin readInitialLanguage
  // pattern): the stored 'neyli_storefront_lang' wins, else Bengali.
  // Changing the language changes ONLY the displayed language.
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('neyli_storefront_lang');
      if (saved === 'en' || saved === 'bn') return saved;
    } catch {
      // storage unavailable — fall back to Bengali
    }
    return 'bn';
  });
  const [route, setRoute] = useState<Route>(parseHash);
  const { settings: site, loaded: settingsLoaded } = useSiteSettings();
  // Live admin catalogue (P2): admin-added products appear without a
  // rebuild. Starts as the cached catalogue (or empty) and refreshes
  // in the background; on any failure it stays empty and the shop
  // renders exactly as before from the built-in list.
  const live = useLiveProducts();
  const { dark, toggleTheme } = useTheme(site.defaultTheme);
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
          i.qty > 0 &&
          // Demo-filler guard (2026-12-03): a filler has no admin
          // record, so it can never be ordered — drop any stale filler
          // line saved before the fix, so it can never reach checkout
          // and show "পণ্যটি এখনো প্রস্তুত নয়".
          !isDemoFillerSlug(i.slug),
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
    try {
      localStorage.setItem('neyli_storefront_lang', lang);
    } catch {
      /* Private mode — the language just resets next visit. */
    }
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('neyli-cart', JSON.stringify(cart));
  }, [cart]);

  // Demo lines never survive into live mode (P3-10): once settings have
  // loaded and say Developer Mode is OFF, drop any demo:true lines from
  // the cart. Waiting for `settingsLoaded` matters — the default is OFF
  // before the first fetch, and dropping demos on the default would
  // wipe a legitimate dev-mode cart. This also runs when a re-validation
  // (P2-4) flips the mode OFF in an open tab.
  useEffect(() => {
    if (!settingsLoaded || site.developerMode) return;
    setCart((prev) => (prev.some((i) => i.demo) ? prev.filter((i) => !i.demo) : prev));
  }, [settingsLoaded, site.developerMode]);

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
  // outside ৳130); free when the subtotal reaches the threshold and the
  // free-delivery switch is ON (Jaber, 2026-12-02) — or when every item
  // in the cart is a free-delivery product (per-product rule).
  const allItemsFree = cart.length > 0 && cart.every((i) => i.freeDelivery === true);
  const deliveryFee = deliveryFeeFor(site, subtotal, delivery, allItemsFree);
  const freeDelivery = orderShipsFree(site, subtotal, allItemsFree);
  const total = subtotal + deliveryFee;

  // DEMO BUTTON RULE (Jaber, 2026-11-30, mode-exclusive): demo products
  // are FULLY orderable while Developer Mode is ON — they ARE the whole
  // catalogue then, with full realistic checkout and no "not available"
  // note. When it is OFF (live), pressing a demo button does NOTHING —
  // no cart change, no drawer, no checkout, no network call, no order.
  // The guard sits at the TOP of both handlers, before any state change.
  // Demo press feedback (P2-20): in live mode a demo tap shows a brief
  // "not available yet" note instead of silence. No "demo" label
  // anywhere the customer can see.
  const flagDemoNote = (p: Product) => {
    setDemoNote(p.slug);
    window.setTimeout(() => setDemoNote(''), 2500);
  };

  function addToCart(p: Product, color: ProductColor, size: string, qty = 1) {
    // Demo-filler guard (2026-12-03): a filler has no admin record and
    // can never be ordered — it must never enter the cart, in ANY mode
    // (the card / product page already show "শীঘ্রই আসছে" instead of
    // a buy button; this is the second line, so no code path can add
    // what the shopper could not pick). The 5 built-in demos are NOT
    // fillers and are unaffected by this guard.
    if (isDemoFiller(p)) return;
    if (p.demo && !site.developerMode) {
      flagDemoNote(p);
      return;
    }
    // Sold-out defence (রূপ, 2026-12-02): a dead variant can never
    // enter the cart from ANY path. The buttons are disabled when sold
    // out; this is the second line, so no code path can add what the
    // shopper could not pick.
    if (!sizeAvailableFor(p, color.name, size)) return;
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
          // Demo flag rides with the line so checkout can refuse it if
          // Developer Mode flips OFF before the order is placed.
          demo: p.demo === true,
          // Per-product free delivery rides with the line too (Jaber,
          // 2026-12-02): an order of only free-delivery lines ships free
          // even below the threshold.
          freeDelivery: p.freeDelivery === true,
        },
      ];
    });
    setAdded(p.slug);
    setTimeout(() => setAdded(''), 1600);
    setCartOpen(true);
  }

  function buyNow(p: Product, color: ProductColor, size: string, qty = 1) {
    // Demo-filler guard (2026-12-03): same as addToCart — a filler
    // must not even reach checkout, so Buy Now does nothing for it
    // (and must not navigate to checkout with an unchanged cart).
    if (isDemoFiller(p)) return;
    if (p.demo && !site.developerMode) {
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
  // P2-5: while settings / the live catalogue are still in flight, a
  // missing product proves nothing — show a loading state, not
  // "not found". Only after both settle is "not found" honest.
  const productPending =
    route.view === 'product' && (!settingsLoaded || live.loaded !== true);
  const announcement =
    site.announcementEnabled && (lang === 'bn' ? site.announcementTextBn : site.announcementTextEn);

  /* SEO — per-route document meta (title, description, canonical,
     Open Graph, JSON-LD) from the admin SEO records baked in at build
     time (src/lib/seo.ts). Runs on every route change; the static
     index.html already carries the home meta for crawlers. */
  const heroImage = site.heroImageUrl || (site.developerMode ? DEMO_HERO_BANNER : undefined);
  useEffect(() => {
    applyPageSeo(seoForRoute(route, product, visible, heroImage));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, product, site]);

  return (
    <div lang={lang} className="min-h-screen bg-stone text-ink dark:bg-[#161a1d] dark:text-[#f0f2ed]">
      {announcement && (
        <p className="truncate bg-[#161a1d] px-4 py-2 text-center text-xs font-semibold tracking-wide text-white dark:bg-black dark:text-[#f0f2ed]">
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
        products={visible}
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
            key={`${route.category ?? ''}|${route.audience ?? ''}|${route.group ?? ''}`}
            t={t}
            lang={lang}
            onAdd={(p) => {
              // Quick-add: first colour with a live size (রূপ) — never
              // a dead size. Fully sold out → nothing (the card button
              // is disabled then).
              const v = quickAddVariant(p);
              if (v) addToCart(p, v.color, v.size);
            }}
            added={added}
            demoNote={demoNote}
            site={site}
            live={live}
            initialCategory={route.category}
            initialAudience={route.audience}
            initialGroup={route.group}
          />
        )}
        {route.view === 'product' && productPending && ROUTE_FALLBACK}
        {route.view === 'product' && !productPending && product && (
          <Suspense fallback={ROUTE_FALLBACK}>
            <ProductDetail t={t} lang={lang} product={product} onAdd={addToCart} onBuyNow={buyNow} site={site} live={live} demoNote={demoNote} />
          </Suspense>
        )}
        {route.view === 'product' && !productPending && !product && (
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
          <Suspense fallback={ROUTE_FALLBACK}>
            <TrackOrderPage t={t} lang={lang} initialOrderCode={route.code ?? ''} />
          </Suspense>
        )}
        {route.view === 'policy' && (
          <Suspense fallback={ROUTE_FALLBACK}>
            <PolicyPage slug={route.slug} t={t} lang={lang} site={site} />
          </Suspense>
        )}
        {route.view === 'checkout' && (
          <Suspense fallback={ROUTE_FALLBACK}>
            <CheckoutView
              t={t}
              lang={lang}
              cart={cart}
              site={site}
              settingsLoaded={settingsLoaded}
              delivery={delivery}
              setDelivery={setDelivery}
              subtotal={subtotal}
              deliveryFee={deliveryFee}
              freeDelivery={freeDelivery}
              total={total}
              onOrderPlaced={() => setCart([])}
            />
          </Suspense>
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

type TopAudience = 'men' | 'women' | 'teens' | 'kids';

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
  products,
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
  // Visible products (mode-exclusive) — the mega menu derives its
  // columns and New Arrivals from these (P1b, ported from the gateway).
  products: Product[];
}) {
  // Mega menu — ported from the gateway (P1b, fixed/src/App.tsx): a wide
  // white panel under the nav with three plain text-link columns
  // (accent-colour caps headings), a vertical divider, NEW ARRIVALS
  // thumbnails (2x2) on the right, and a "View All" link at the bottom
  // left under a divider line. One shared panel serves Shop AND the
  // audience items (Men / Women / Teens / Kids). HOVER opens the menu;
  // there is NO arrow/chevron next to Shop. CLICKING "Shop" itself goes
  // to the shop page (#/shop) — it does not toggle the menu. The menu
  // closes 150ms after the mouse leaves the nav + panel zone, on
  // Escape, on outside click, or when any menu link is followed.
  // Same-page hash links only (#/shop/..., #/product/...) — the shop IS
  // the Vercel site, so no cross-origin vercelShop links here.
  const [menuOpen, setMenuOpen] = useState<'shop' | TopAudience | null>(null);
  const closeTimer = useRef<number | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  const cancelClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setMenuOpen(null), 150);
  };
  const openMenu = (kind: 'shop' | TopAudience) => {
    cancelClose();
    setMenuOpen(kind);
  };

  type MegaLink = { href: string; label: string };
  type MegaColumn = { key: string; heading: string; links: MegaLink[] };
  const groupHeading = (g: string) =>
    g === 'topwear'
      ? t.megaTopwear
      : g === 'bottomwear'
        ? t.megaBottomwear
        : g === 'traditional'
          ? t.megaTraditional
          : g;
  const categoryLink = (p: Product): MegaLink => ({
    href: `#/shop/category/${encodeURIComponent(p.category)}`,
    label: lang === 'bn' ? p.categoryBn : p.category,
  });
  const distinctCategoryLinks = (ps: Product[]): MegaLink[] => {
    const seen = new Set<string>();
    const links: MegaLink[] = [];
    for (const p of ps) {
      if (seen.has(p.category)) continue;
      seen.add(p.category);
      links.push(categoryLink(p));
    }
    return links;
  };
  const GROUP_ORDER = ['topwear', 'bottomwear', 'traditional'];
  const groupColumns = (ps: Product[]): MegaColumn[] => {
    const byGroup = new Map<string, Product[]>();
    for (const p of ps) {
      const list = byGroup.get(p.group) ?? [];
      list.push(p);
      byGroup.set(p.group, list);
    }
    const ordered = [
      ...GROUP_ORDER.filter((g) => byGroup.has(g)),
      ...[...byGroup.keys()].filter((g) => !GROUP_ORDER.includes(g)),
    ];
    return ordered.map((g) => ({
      key: g,
      heading: groupHeading(g),
      links: distinctCategoryLinks(byGroup.get(g)!),
    }));
  };
  const subColumns = (aud: 'teens' | 'kids', ps: Product[]): MegaColumn[] => {
    const subs: { key: string; audience: string; heading: string }[] =
      aud === 'teens'
        ? [
            { key: 'teens-boys', audience: 'teens-boys', heading: t.audTeenBoys },
            { key: 'teens-girls', audience: 'teens-girls', heading: t.audTeenGirls },
          ]
        : [
            { key: 'kids-boys', audience: 'kids-boys', heading: t.audBoys },
            { key: 'kids-girls', audience: 'kids-girls', heading: t.audGirls },
          ];
    const cols: MegaColumn[] = [];
    for (const s of subs) {
      const sub = ps.filter((p) => p.audience === s.audience);
      if (sub.length === 0) continue;
      cols.push({ key: s.key, heading: s.heading, links: distinctCategoryLinks(sub) });
    }
    const direct = ps.filter((p) => p.audience === aud);
    if (direct.length > 0) {
      cols.push({
        key: aud,
        heading: aud === 'teens' ? t.audTeens : t.audKids,
        links: distinctCategoryLinks(direct),
      });
    }
    return cols;
  };
  const audLabel = (aud: TopAudience) =>
    aud === 'men' ? t.audMen : aud === 'women' ? t.audWomen : aud === 'teens' ? t.audTeens : t.audKids;
  // Top audiences present in the visible list, in nav order — an
  // audience with no products gets no nav item and no panel.
  const presentAudiences = (['men', 'women', 'teens', 'kids'] as const).filter((aud) =>
    products.some((p) => matchesAudience(p, aud)),
  );
  const newArrivals = products.filter((p) => p.isNew).slice(0, 4);
  const panel =
    menuOpen === null
      ? null
      : menuOpen === 'shop'
        ? {
            columns: groupColumns(products),
            newArrivals,
            viewAllHref: '#/shop',
            viewAllLabel: t.viewAll,
          }
        : {
            columns:
              menuOpen === 'men' || menuOpen === 'women'
                ? groupColumns(products.filter((p) => matchesAudience(p, menuOpen)))
                : subColumns(menuOpen, products.filter((p) => matchesAudience(p, menuOpen))),
            newArrivals: products
              .filter((p) => matchesAudience(p, menuOpen) && p.isNew)
              .slice(0, 4),
            viewAllHref: `#/shop/audience/${menuOpen}`,
            viewAllLabel: `${t.viewAll} ${audLabel(menuOpen)}`,
          };
  useEffect(() => {
    if (menuOpen === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(null);
    };
    const onDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setMenuOpen(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [menuOpen]);
  useEffect(
    () => () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    },
    [],
  );
  // Close the panel on navigation (same-page hash links keep this
  // header mounted, unlike the gateway's cross-origin links).
  useEffect(() => {
    const onHash = () => setMenuOpen(null);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const pillLink =
    'shrink-0 whitespace-nowrap rounded-md border border-transparent px-3 py-1.5 transition-colors hover:bg-stone-dark hover:text-pine dark:hover:bg-[#26292e] dark:hover:text-[#f0f2ed]';
  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-line bg-stone/95 backdrop-blur dark:border-[#2e3237] dark:bg-[#1d1f24]/95">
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
        <a href={gatewayUrl()} className="flex shrink-0 items-center whitespace-nowrap" onClick={() => setMobileNav(false)}>
          <img
            src={dark ? './assets/aistudio/nylilife_for_dark_footer.svg' : './assets/aistudio/nylilifebg_for_light_b_7d91a838.svg'}
            alt="Neyli Life"
            className="h-[18px] w-auto shrink-0 sm:h-7"
          />
        </a>
        <nav className="ml-6 hidden items-center gap-2 text-sm font-medium lg:flex" aria-label="Main">
          <a href={gatewayUrl()} className="hover:text-royal dark:hover:text-[#0c96fe]">{t.home}</a>
          {/* Shop — HOVER opens the mega menu (no chevron); CLICKING Shop
              goes to the shop page (#/shop). The panel lives below. */}
          <div onMouseEnter={() => openMenu('shop')} onMouseLeave={scheduleClose}>
            <a
              href="#/shop"
              aria-haspopup="true"
              aria-expanded={menuOpen === 'shop'}
              className={`inline-flex cursor-pointer items-center gap-1 ${pillLink} ${
                menuOpen === 'shop' ? 'bg-stone-dark text-pine dark:bg-[#26292e] dark:text-[#f0f2ed]' : ''
              }`}
            >
              {t.shop}
            </a>
          </div>
          {/* Audience nav — Men / Women / Teens / Kids, DATA-DRIVEN: an
              item appears only when at least one product carries that
              audience. Hovering opens the SAME shared mega panel as Shop,
              with that audience's columns; clicking goes to its shop page. */}
          {presentAudiences.map((aud) => (
            <div key={aud} onMouseEnter={() => openMenu(aud)} onMouseLeave={scheduleClose}>
              <a
                href={`#/shop/audience/${aud}`}
                aria-haspopup="true"
                aria-expanded={menuOpen === aud}
                className={`inline-flex cursor-pointer items-center gap-1 ${pillLink} ${
                  menuOpen === aud ? 'bg-stone-dark text-pine dark:bg-[#26292e] dark:text-[#f0f2ed]' : ''
                }`}
              >
                {audLabel(aud)}
              </a>
            </div>
          ))}
          {!isCheckout && (
            <>
              <a href="#how" onClick={(e) => scrollToSection(e, 'how')} className="hover:text-royal dark:hover:text-[#0c96fe]">{t.howToOrder}</a>
              <a href="#contact" onClick={(e) => scrollToSection(e, 'contact')} className="hover:text-royal dark:hover:text-[#0c96fe]">{t.contact}</a>
            </>
          )}
          {/* Track Order (P3-20) — the footer had the only link; the
              header had none. */}
          <a href="#/track-order" className="hover:text-royal dark:hover:text-[#0c96fe]">{t.footerTrackOrder}</a>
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

      {/* Mega menu panel — same design as the gateway (P1b): three plain
          text-link columns on the left (small orange caps headings), a
          vertical divider, then a NEW ARRIVALS column on the right with
          a 2x2 grid of photos + truncated names, and "View All" in
          orange at the bottom left under a divider line. */}
      {panel !== null && (
        <div
          className="absolute left-1/2 top-full hidden w-[min(980px,calc(100vw-2rem))] -translate-x-1/2 rounded-b-lg border border-[#dfe3e8] bg-white shadow-[0_24px_50px_rgba(11,42,74,0.14)] dark:border-[#2e3237] dark:bg-[#1d1f24] dark:shadow-[0_24px_50px_rgba(0,0,0,0.5)] lg:block"
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
        >
          <div className="px-6 py-6">
            <div className="flex gap-8">
              <div className="flex flex-1 gap-10">
                {panel.columns.map((g) => (
                  <div key={g.key} className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#ea580c] dark:text-[#f97316]">
                      {g.heading}
                    </p>
                    <ul className="mt-3 space-y-2.5">
                      {g.links.map((l) => (
                        <li key={l.href}>
                          <a
                            href={l.href}
                            className="text-sm text-[#3d444a] transition-colors hover:text-[#056dc4] dark:text-[#c9cdc4] dark:hover:text-[#0c96fe]"
                          >
                            {l.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              {panel.newArrivals.length > 0 && (
                <>
                  <div aria-hidden="true" className="w-px shrink-0 self-stretch bg-[#dfe3e8] dark:bg-[#2e3237]" />
                  <div className="w-[296px] shrink-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#ea580c] dark:text-[#f97316]">
                      {t.megaNewArrivals}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      {panel.newArrivals.map((p) => (
                        <a key={p.id} href={`#/product/${p.slug}`} className="group/na block min-w-0">
                          <div className="overflow-hidden rounded-md border border-[#dfe3e8] bg-white transition-colors duration-200 group-hover/na:border-[#0c63e5] dark:border-[#2e3237] dark:bg-[#26292e] dark:group-hover/na:border-[#0c96fe]">
                            <img
                              src={p.image}
                              alt={lang === 'bn' ? p.nameBn : p.name}
                              loading="lazy"
                              decoding="async"
                              className="aspect-square w-full bg-[#f4f5f2] object-contain transition-transform duration-300 group-hover/na:scale-[1.04] dark:bg-[#26292e]"
                            />
                          </div>
                          <p className="mt-1.5 truncate text-xs font-medium text-[#3d444a] transition-colors group-hover/na:text-[#056dc4] dark:text-[#c9cdc4] dark:group-hover/na:text-[#0c96fe]">
                            {lang === 'bn' ? p.nameBn : p.name}
                          </p>
                        </a>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="mt-5 border-t border-[#dfe3e8] pt-4 dark:border-[#2e3237]">
              <a
                href={panel.viewAllHref}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#ea580c] transition-colors hover:text-[#c2410c] dark:text-[#f97316] dark:hover:text-[#fb923c]"
              >
                {panel.viewAllLabel} <ChevronRight size={14} />
              </a>
            </div>
          </div>
        </div>
      )}

      {mobileNav && (
        <nav className="border-t border-line bg-stone px-4 py-3 dark:border-[#2e3237] dark:bg-[#1d1f24] lg:hidden">
          <div className="flex flex-col gap-1 text-base font-medium">
            <a href={gatewayUrl()} onClick={() => setMobileNav(false)} className="rounded-lg px-3 py-3 hover:bg-stone-dark dark:hover:bg-[#26292e]">{t.home}</a>
            <a href="#/shop" onClick={() => setMobileNav(false)} className="rounded-lg px-3 py-3 hover:bg-stone-dark dark:hover:bg-[#26292e]">{t.shop}</a>
            <a href="#/track-order" onClick={() => setMobileNav(false)} className="rounded-lg px-3 py-3 hover:bg-stone-dark dark:hover:bg-[#26292e]">{t.footerTrackOrder}</a>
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
  // Hero image — MODE-EXCLUSIVE (Jaber, 2026-11-30): Jaber's own
  // heroImageUrl always wins; otherwise the demo hero banner while
  // Developer Mode is ON; while OFF, the first VISIBLE (real) product's
  // photo. When there is no visible product at all (OFF + zero real
  // products — the current state), the hero degrades to the plain
  // navy brand-color block: never a crash, never a broken image, and
  // never a hidden demo's photo.
  const visible = visibleProducts(site, live);
  const heroProduct = visible[0];
  const heroSrc =
    site.heroImageUrl || (site.developerMode ? DEMO_HERO_BANNER : heroProduct?.gallery[0]);
  // "Why Neyli Life" photo — the linen shirt while it is visible, else
  // the first visible product; nothing when nothing is visible, so a
  // hidden demo's photo/link can never show in live mode. The shirt is
  // looked up by its catalogue slug (PRODUCTS[1].slug), not a hardcoded
  // string (P3-34).
  const whyProduct =
    visible.find((p) => p.slug === PRODUCTS[1].slug) ?? heroProduct;
  // "View Collection" goes to a real collection (P3-31): the Featured
  // group when any product is featured, else the plain shop.
  const collectionLink = visible.some((p) => p.featured) ? '#/shop/group/featured' : '#/shop';
  return (
    <>
      {/* The one and only main hero — FabriLife model, as Jaber decided
          2026-11-29: ONLY the big image, no headline, no tagline, no text
          on the image. Same as the gateway hero: the image is a link to
          the shop, two small Apple-style pill buttons at the bottom
          centre. The hero banner keeps object-cover (only product photos
          are object-contain — never cropped). */}
      <section className="relative">
        <a href="#/shop" className="block">
          {heroSrc ? (
            <img
              src={heroSrc}
              // Generic alt unless the hero really IS that product's
              // photo (P3-21): a demo banner / Cloudinary URL is not
              // the first product, so it must not carry its name.
              alt={heroProduct && heroSrc === heroProduct.gallery[0] ? (lang === 'bn' ? heroProduct.nameBn : heroProduct.name) : 'Neyli Life'}
              width={2736}
              height={912}
              fetchPriority="high"
              loading="eager"
              decoding="async"
              // Mobile hero is shorter (P2-9): ~38vh / 240px min under
              // 640px, so the image is far less cropped on phones.
              // Desktop hero unchanged.
              className="h-[38vh] min-h-[240px] w-full object-cover sm:h-[66vh] sm:min-h-[380px]"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-[38vh] min-h-[240px] w-full bg-[#0b2a4a] sm:h-[66vh] sm:min-h-[380px]"
            />
          )}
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
            href={collectionLink}
            className="inline-flex min-h-9 items-center justify-center rounded-full bg-white/90 px-5 text-xs font-semibold tracking-[0.12em] text-[#161a1d] backdrop-blur transition-colors hover:bg-white dark:bg-[#f0f2ed]/90 dark:text-[#161a1d] dark:hover:bg-[#f0f2ed]"
          >
            {t.viewCollection}
          </a>
        </div>
      </section>

      {/* Home v2 sections (gateway layout): New Arrivals first, then
          Featured, then one section per group. See HomeSections below. */}
      <HomeSections t={t} lang={lang} site={site} live={live} />

      {/* Categories — hidden entirely when nothing is visible (P2-6):
          an empty chip row in real mode served no one. Category names
          render in Bengali in Bengali mode (P2-8). */}
      {visible.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-4 sm:px-6">
          <h2 className="font-display text-3xl font-semibold text-pine dark:text-[#f0f2ed]">{t.categories}</h2>
          <div className="mt-5 flex flex-wrap gap-2">
            {categoriesOf(visibleProducts(site, live)).map((c) => (
              <a
                key={c}
                href={`#/shop/category/${encodeURIComponent(c)}`}
                className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-5 text-sm font-semibold hover:border-royal hover:text-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:hover:border-[#0c96fe] dark:hover:text-[#0c96fe]"
              >
                {lang === 'bn' ? categoryBnFor(visible, c) : c}
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Why Neyli Life — editorial split, rebuilt 2026-11-29 (Jaber):
          the 3-box card system is gone. Left: one visible product photo
          (the linen shirt while it is visible, else the first visible
          product — object-contain, never cropped, links to its product
          page; no photo at all when nothing is visible). Right: the same
          three points as a quiet numbered editorial list, hairline rules
          between them, no boxes, no clutter. Same texts, Bengali first,
          both modes. */}
      {/* Why Neyli Life — hidden entirely when nothing is visible (P2-6);
          the photo-column gating inside stays as-is. */}
      {visible.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-12">
        <div className="grid items-start gap-8 md:grid-cols-[42%_58%] md:gap-10">
          {whyProduct && (
            <a
              href={`#/product/${whyProduct.slug}`}
              className="block overflow-hidden rounded-2xl border border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]"
              aria-label={lang === 'bn' ? whyProduct.nameBn : whyProduct.name}
            >
              <img
                src={whyProduct.gallery[0]}
                alt={lang === 'bn' ? whyProduct.nameBn : whyProduct.name}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full object-contain"
              />
            </a>
          )}
          <div className={whyProduct ? undefined : 'md:col-span-2'}>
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
      )}
    </>
  );
}

/* ---------------- Home v2 sections (gateway layout) ----------------
   Order: New Arrivals FIRST, Featured second, then one section per
   group (Topwear, Bottomwear, Traditional). Sections are determined by
   the VISIBLE products only — MODE-EXCLUSIVE (Jaber, 2026-11-30): in
   Developer Mode ON the demos ARE the catalogue (5 built-ins + demo
   fillers); in OFF only real products populate them. There is no
   real/demo split here anymore — New Arrivals / Featured / group lists
   all come straight from visibleProducts, in catalogue order.
   - New Arrivals: up to 10 small square thumbs, NO hero, 2 rows of 5.
   - Featured / groups: hero + up to 6 small thumbs. The hero is the
     section's first visible product with the featured flag, else its
     first visible product — a demo in dev mode, real in live mode.
   - Small thumbs: compact square, price pill only (like the gateway),
     linking to the product page. Tight section gaps.
   - Zero visible products → zero sections (the honest empty state;
     the Shop grid shows its own empty box). Nothing crashes.
   - Every section ends with its "আরো দেখুন" (View More) button
     linking to #/shop. Product photos stay object-contain (no-crop). */

interface HomeSection {
  key: string;
  eyebrow: string;
  title: string;
  products: Product[];
  /** false for New Arrivals: no big hero — just the thumbs. */
  hero: boolean;
  /** The section's hero product (first visible featured, else first
      visible — a demo in dev mode, real in live mode). */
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
  const sections: HomeSection[] = [];

  // 1) New Arrivals — visible new products, in catalogue order.
  const newList = all.filter((p) => p.isNew);
  if (newList.length > 0) {
    sections.push({ key: 'new', eyebrow: 'NEW', title: t.newArrivals, products: newList, hero: false });
  }

  // 2) Featured — visible featured products, in catalogue order.
  const featuredList = all.filter((p) => p.featured);
  if (featuredList.length > 0) {
    sections.push({
      key: 'featured',
      eyebrow: 'FEATURED',
      title: t.featured,
      products: featuredList,
      hero: true,
      heroProduct: featuredList[0],
    });
  }

  // 3) One section per group, in fixed order — only groups with visible
  // products get a section.
  for (const g of ['topwear', 'bottomwear', 'traditional'] as const) {
    const group = all.filter((p) => p.group === g);
    if (group.length === 0) continue;
    sections.push({
      key: `group-${g}`,
      eyebrow: g.toUpperCase(),
      title: t[g],
      products: group,
      hero: true,
      heroProduct: group.find((p) => p.featured) ?? group[0],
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
  // View More / section-name link (P1-3): a group section opens its own
  // group page (#/shop/group/<groupKey>) with ALL its categories —
  // not just its first category; New Arrivals / Featured open their own
  // group pages too, so every section product is reachable (P2-10).
  const shopLink =
    section.key === 'new'
      ? '#/shop/group/new'
      : section.key === 'featured'
        ? '#/shop/group/featured'
        : section.key.startsWith('group-')
          ? `#/shop/group/${section.key.slice('group-'.length)}`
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
                src={sizedImage(hero.image, 1000)}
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
        src={sizedImage(product.image, 600)}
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
  initialGroup,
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
  initialGroup?: string;
}) {
  const [cat, setCat] = useState(initialCategory ?? 'all');
  const [aud, setAud] = useState<'' | Audience>(
    initialAudience === 'men' || initialAudience === 'women' || initialAudience === 'teens' || initialAudience === 'kids'
      ? initialAudience
      : '',
  );
  // Group filter from the #/shop/group/<key> route (P1-3): 'new' /
  // 'featured' / a product group. A group page shows the whole section.
  const [group, setGroup] = useState(initialGroup ?? '');
  const [query, setQuery] = useState('');
  const [offer, setOffer] = useState<'all' | 'new' | 'freedelivery'>('all');

  // Shop pagination (performance, 2026-11-30): show 12 at a time so a
  // big catalogue does not render (and download) everything at once.
  // Resets to the first 12 whenever the filter or search changes.
  // Homepage sections are untouched — they keep their own layout.
  const [visibleCount, setVisibleCount] = useState(12);
  useEffect(() => {
    setVisibleCount(12);
  }, [cat, aud, offer, query, group]);

  // A new deep link (#/shop/category/… or #/shop/audience/… or
  // #/shop/group/…) remounts the Shop (key in App), so the initial
  // values above are enough.
  // Mode-exclusive: this grid shows exactly visibleProducts — demos
  // while Developer Mode is ON, real products only while OFF. Demo
  // card buttons are fully orderable while ON, and stay inert via the
  // demo guard in addToCart (App) while OFF. Live admin products are
  // in this list too, with their real categories.
  const all = visibleProducts(site, live);
  const categories = categoriesOf(all);
  const audLabelKey =
    aud === 'men' ? 'audMen' : aud === 'women' ? 'audWomen' : aud === 'teens' ? 'audTeens' : aud === 'kids' ? 'audKids' : '';
  const groupLabel = group === 'new' ? t.newArrivals : group === 'featured' ? t.featured : group ? (t[group] ?? group) : '';
  // Breadcrumb label (P2-8): the category shows in Bengali in Bengali
  // mode; a group page shows its group title.
  const activeLabel = groupLabel || (cat !== 'all' ? (lang === 'bn' ? categoryBnFor(all, cat) : cat) : audLabelKey ? t[audLabelKey] : null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((p) => {
      if (group === 'new' && !p.isNew) return false;
      if (group === 'featured' && !p.featured) return false;
      if (group && group !== 'new' && group !== 'featured' && p.group !== group) return false;
      if (cat !== 'all' && p.category !== cat) return false;
      if (!matchesAudience(p, aud)) return false;
      if (offer === 'new' && !p.isNew) return false;
      if (offer === 'freedelivery' && (!freeDeliveryActive(site) || p.price < site.freeDeliveryMin)) return false;
      // Search (P3-17): name / category / fabric / detail, in both
      // languages — a Bengali query matches the Bengali fields.
      if (
        q &&
        !(
          p.name.toLowerCase().includes(q) ||
          p.nameBn.includes(query.trim()) ||
          p.category.toLowerCase().includes(q) ||
          p.categoryBn.includes(query.trim()) ||
          p.fabric.toLowerCase().includes(q) ||
          p.fabricBn.includes(query.trim()) ||
          p.detail.toLowerCase().includes(q) ||
          p.detailBn.includes(query.trim())
        )
      )
        return false;
      return true;
    });
  }, [all, cat, aud, query, offer, group, site.freeDeliveryMin, site.freeDeliveryEnabled]);

  const hasFilter = cat !== 'all' || aud !== '' || offer !== 'all' || query.trim() !== '' || group !== '';
  const clearAll = () => {
    setCat('all');
    setAud('');
    setQuery('');
    setOffer('all');
    setGroup('');
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-8">
      {/* Breadcrumb */}
      <nav className="flex flex-wrap items-center gap-1.5 text-sm text-muted dark:text-[#9aa0a6]" aria-label="Breadcrumb">
        <a href={gatewayUrl()} className="hover:text-royal dark:hover:text-[#0c96fe]">{t.home}</a>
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
            {freeDeliveryActive(site) && (
              <li>
                <button
                  onClick={() => setOffer('freedelivery')}
                  className={`w-full rounded-lg px-2 py-1.5 text-left hover:bg-stone-dark dark:hover:bg-[#26292e] ${offer === 'freedelivery' ? 'font-bold text-royal dark:text-[#0c96fe]' : ''}`}
                >
                  {t.freeDeliveryOffer} · {formatTaka(site.freeDeliveryMin)}+
                </button>
              </li>
            )}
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
                    <span>{lang === 'bn' ? categoryBnFor(all, c) : c}</span>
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
                  {lang === 'bn' ? categoryBnFor(all, c) : c} · {n}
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
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {list.slice(0, visibleCount).map((p) => (
                  <ProductCard key={p.id} t={t} lang={lang} product={p} onAdd={onAdd} added={added === p.slug} demoNote={demoNote === p.slug} layout="shop" site={site} />
                ))}
              </div>
              {visibleCount < list.length && (
                <div className="mt-6 text-center">
                  <button
                    onClick={() => setVisibleCount((c) => c + 12)}
                    className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-6 text-sm font-semibold text-pine transition-colors hover:border-royal hover:text-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:text-[#f0f2ed] dark:hover:border-[#0c96fe] dark:hover:text-[#0c96fe]"
                  >
                    {t.viewMore}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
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
            {/* Label derived from the real URL (P3-16) — never a hardcoded
                handle that may not match the link. */}
            <p className="mt-1 break-all font-bold">{site.facebookUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}</p>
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
            <a href={gatewayUrl()} className="inline-flex shrink-0 items-center whitespace-nowrap" aria-label="Neyli Life">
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
              {freeDeliveryActive(site) && (
                <>
                  {' · '}
                  <span className="whitespace-nowrap">
                    {lang === 'bn'
                      ? `${formatTaka(site.freeDeliveryMin)}-র উপরে ফ্রি ডেলিভারি`
                      : `Free delivery over ${formatTaka(site.freeDeliveryMin)}`}
                  </span>
                </>
              )}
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
                  <img src={sizedImage(i.image, 600)} alt={i.name} className="h-20 w-20 shrink-0 rounded-lg bg-stone object-contain dark:bg-[#26292e]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold leading-snug">{lang === 'bn' ? i.nameBn : i.name}</p>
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
                <dd className="taka font-bold">{freeDelivery ? formatTaka(0) : formatTaka(deliveryFee)}</dd>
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
