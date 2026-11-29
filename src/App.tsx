import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  ChevronRight,
  Facebook,
  Mail,
  Menu,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { STRINGS, type Lang } from './i18n';
import { useSiteSettings, type SiteSettings } from './siteSettings';
import {
  CATEGORIES,
  DELIVERY_INSIDE,
  DELIVERY_OUTSIDE,
  FACEBOOK_URL,
  formatTaka,
  MESSENGER_URL,
  productBySlug,
  PRODUCTS,
  type Product,
  type ProductColor,
} from './data/products';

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

type Route = { view: 'home' } | { view: 'shop' } | { view: 'product'; slug: string };

function parseHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  const parts = h.split('/').filter(Boolean);
  if (parts[0] === 'shop') return { view: 'shop' };
  if (parts[0] === 'product' && parts[1]) return { view: 'product', slug: parts[1] };
  return { view: 'home' };
}

function go(path: string) {
  window.location.hash = '#/' + path;
  window.scrollTo({ top: 0 });
}

export default function App() {
  const [lang, setLang] = useState<Lang>('bn');
  const [route, setRoute] = useState<Route>(parseHash);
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
  const [delivery, setDelivery] = useState<'inside' | 'outside'>('inside');
  const [added, setAdded] = useState('');

  const t = STRINGS[lang];

  // Live site settings from the admin (Render) — renders instantly from
  // built-in defaults, then upgrades in the background when the fetch lands.
  const site = useSiteSettings();

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    localStorage.setItem('neyli-cart', JSON.stringify(cart));
  }, [cart]);

  const cartCount = cart.reduce((s, i) => s + i.qty, 0);
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const deliveryFee = cart.length === 0 ? 0 : delivery === 'inside' ? DELIVERY_INSIDE : DELIVERY_OUTSIDE;
  const total = subtotal + deliveryFee;

  function addToCart(p: Product, color: ProductColor, size: string, qty = 1) {
    const key = p.slug + '|' + color.name + '|' + size;
    setCart((prev) => {
      const found = prev.find((i) => i.slug + '|' + i.color + '|' + i.size === key);
      if (found) {
        return prev.map((i) =>
          i.slug + '|' + i.color + '|' + i.size === key ? { ...i, qty: i.qty + qty } : i,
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
          qty,
        },
      ];
    });
    setAdded(p.slug);
    setTimeout(() => setAdded(''), 1600);
    setCartOpen(true);
  }

  function setQty(slug: string, color: string, size: string, qty: number) {
    setCart((prev) =>
      qty <= 0
        ? prev.filter((i) => !(i.slug === slug && i.color === color && i.size === size))
        : prev.map((i) => (i.slug === slug && i.color === color && i.size === size ? { ...i, qty } : i)),
    );
  }

  function whatsappLink(): string {
    // Bug fix: the order message used to send English product/colour names
    // even in Bengali mode. Send the language the customer is using.
    const lines = [
      lang === 'bn' ? 'Neyli Life — নতুন অর্ডার' : 'Neyli Life — New Order',
      '-------------------------',
      ...cart.map(
        (i) =>
          `• ${lang === 'bn' ? i.nameBn : i.name} (${lang === 'bn' ? i.colorBn : i.color}, ${i.size}) x ${i.qty} — ${formatTaka(i.price * i.qty)}`,
      ),
      '-------------------------',
      `${t.subtotal}: ${formatTaka(subtotal)}`,
      `${t.delivery}: ${formatTaka(deliveryFee)} (${
        delivery === 'inside' ? (lang === 'bn' ? 'ঢাকার ভেতরে' : 'Inside Dhaka') : lang === 'bn' ? 'ঢাকার বাইরে' : 'Outside Dhaka'
      })`,
      `${t.total}: ${formatTaka(total)}`,
      lang === 'bn' ? 'পেমেন্ট: ক্যাশ অন ডেলিভারি' : 'Payment: Cash on Delivery',
      '',
      lang === 'bn' ? 'নাম:' : 'Name:',
      lang === 'bn' ? 'ঠিকানা:' : 'Address:',
      lang === 'bn' ? 'ফোন:' : 'Phone:',
    ];
    return `https://wa.me/${site.whatsappNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  const product = route.view === 'product' ? productBySlug(route.slug) : undefined;
  const announcement =
    site.announcementEnabled && (lang === 'bn' ? site.announcementTextBn : site.announcementTextEn);

  return (
    <div lang={lang} className="min-h-screen bg-stone text-ink">
      {announcement && (
        <p className="bg-ink px-4 py-2 text-center text-xs font-semibold tracking-wide text-white">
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
        route={route}
      />
      <main>
        {route.view === 'home' && (
          <Home
            t={t}
            lang={lang}
            site={site}
            onAdd={(p) => addToCart(p, p.colors[0], p.sizes[0])}
            added={added}
          />
        )}
        {route.view === 'shop' && (
          <Shop t={t} lang={lang} onAdd={(p) => addToCart(p, p.colors[0], p.sizes[0])} added={added} />
        )}
        {route.view === 'product' && product && (
          <ProductDetail t={t} lang={lang} product={product} onAdd={addToCart} whatsappNumber={site.whatsappNumber} />
        )}
        {route.view === 'product' && !product && (
          <div className="mx-auto max-w-3xl px-4 py-24 text-center">
            <p className="text-lg font-semibold">{t.notFound}</p>
            <p className="mt-2 text-muted">{t.notFoundSub}</p>
            <button
              onClick={() => go('shop')}
              className="mt-6 inline-flex min-h-12 items-center rounded-full bg-royal px-6 font-semibold text-white"
            >
              {t.backToShop}
            </button>
          </div>
        )}
        <HowToOrder t={t} />
        <ContactSection t={t} lang={lang} site={site} />
      </main>
      <Footer t={t} lang={lang} site={site} />
      {/* Sticky cart button: always reachable on mobile, shows count + total. */}
      {cartCount > 0 && !cartOpen && (
        <button
          onClick={() => setCartOpen(true)}
          aria-label={t.yourCart}
          className="fixed bottom-5 right-5 z-40 inline-flex min-h-14 items-center gap-2 rounded-full bg-accent px-5 font-semibold text-white shadow-lg shadow-accent/30 hover:bg-accent-deep"
        >
          <ShoppingBag size={20} />
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white px-1 text-sm font-bold text-accent-deep">
            {cartCount}
          </span>
          <span className="taka">{formatTaka(total)}</span>
        </button>
      )}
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
        total={total}
        whatsappLink={whatsappLink()}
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
}: {
  t: Record<string, string>;
  lang: Lang;
  setLang: (l: Lang) => void;
  cartCount: number;
  onCart: () => void;
  mobileNav: boolean;
  setMobileNav: (v: boolean) => void;
  route: Route;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-stone/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <button
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-stone-dark lg:hidden"
          onClick={() => setMobileNav(!mobileNav)}
          aria-label="Menu"
        >
          {mobileNav ? <X size={22} /> : <Menu size={22} />}
        </button>
        <a href="#/" className="flex items-center gap-2.5" onClick={() => setMobileNav(false)}>
          <img
            src="./assets/aistudio/nylilifeicon_for_light_b_6da83587.svg"
            alt="Neyli Life"
            className="h-9 w-9"
          />
          <span className="font-display text-2xl font-semibold tracking-wide text-pine">
            Neyli <span className="text-royal">Life</span>
          </span>
        </a>
        <nav className="ml-6 hidden items-center gap-6 text-sm font-medium lg:flex">
          <a href="#/" className="hover:text-royal">{t.home}</a>
          <a href="#/shop" className="hover:text-royal">{t.shop}</a>
          <a href="#how" className="hover:text-royal">{t.howToOrder}</a>
          <a href="#contact" className="hover:text-royal">{t.contact}</a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-full border border-line bg-white p-1 text-xs font-semibold">
            <button
              onClick={() => setLang('bn')}
              className={`min-h-8 rounded-full px-3 ${lang === 'bn' ? 'bg-royal text-white' : 'text-ink-soft'}`}
            >
              বাংলা
            </button>
            <button
              onClick={() => setLang('en')}
              className={`min-h-8 rounded-full px-3 ${lang === 'en' ? 'bg-royal text-white' : 'text-ink-soft'}`}
            >
              EN
            </button>
          </div>
          <button
            onClick={onCart}
            className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-royal text-white"
            aria-label={t.cart}
          >
            <ShoppingBag size={20} />
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>
      {mobileNav && (
        <nav className="border-t border-line bg-stone px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1 text-base font-medium">
            <a href="#/" onClick={() => setMobileNav(false)} className="rounded-lg px-3 py-3 hover:bg-stone-dark">{t.home}</a>
            <a href="#/shop" onClick={() => setMobileNav(false)} className="rounded-lg px-3 py-3 hover:bg-stone-dark">{t.shop}</a>
            <a href="#how" onClick={() => setMobileNav(false)} className="rounded-lg px-3 py-3 hover:bg-stone-dark">{t.howToOrder}</a>
            <a href="#contact" onClick={() => setMobileNav(false)} className="rounded-lg px-3 py-3 hover:bg-stone-dark">{t.contact}</a>
          </div>
        </nav>
      )}
    </header>
  );
}

/* ---------------- Home ---------------- */

function Home({
  t,
  lang,
  site,
  onAdd,
  added,
}: {
  t: Record<string, string>;
  lang: Lang;
  site: SiteSettings;
  onAdd: (p: Product) => void;
  added: string;
}) {
  const hero = PRODUCTS[0];
  // The one and only main hero — FabriLife model: ONLY the big image.
  // No headline, no tagline, no text on the image at all. The image comes
  // from Site Settings (uploaded in the admin); without one it falls back
  // to the first product photo. The small pill button label comes from Settings too.
  const heroImg = site.heroImageUrl || hero.gallery[0];
  const button = lang === 'bn' ? site.heroButtonBn : site.heroButtonEn;
  return (
    <>
      {/* ONE big full-bleed hero image only — no text on it. */}
      <section className="relative">
        <img
          src={heroImg}
          alt={lang === 'bn' ? hero.nameBn : hero.name}
          width={1600}
          height={1000}
          fetchPriority="high"
          loading="eager"
          decoding="async"
          sizes="100vw"
          className="h-[60vh] min-h-[380px] w-full object-cover sm:h-[66vh]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/30 to-transparent"
        />
        {/* Small Apple-style pill buttons, centred at the bottom — quiet, not bold. */}
        <div className="absolute inset-x-0 bottom-5 flex flex-wrap items-center justify-center gap-2 px-4">
          <a
            href="#/shop"
            className="inline-flex min-h-9 items-center justify-center rounded-full bg-ink/90 px-5 text-xs font-semibold tracking-[0.12em] text-white backdrop-blur transition-colors hover:bg-ink"
          >
            {button}
          </a>
          <a
            href="#featured"
            className="inline-flex min-h-9 items-center justify-center rounded-full bg-white/90 px-5 text-xs font-semibold tracking-[0.12em] text-ink backdrop-blur transition-colors hover:bg-white"
          >
            {t.viewCollection}
          </a>
        </div>
      </section>

      <TrustStrip t={t} />

      <section id="featured" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-deep">{t.only5}</p>
            <h2 className="font-display mt-2 text-3xl font-semibold text-pine sm:text-4xl">{t.featured}</h2>
            <p className="mt-2 text-muted">{t.featuredSub}</p>
          </div>
          <a href="#/shop" className="inline-flex min-h-11 items-center gap-1 font-semibold text-royal">
            {t.viewAll5} <ChevronRight size={18} />
          </a>
        </div>
        {/* Hybrid plan: 3 featured products on the landing page; all 5 live in Shop. */}
        <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
          {PRODUCTS.slice(0, 3).map((p, i) => (
            <ProductCard
              key={p.id}
              t={t}
              lang={lang}
              product={p}
              onAdd={onAdd}
              added={added === p.slug}
              badge={i === 0 ? t.bestseller : undefined}
            />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-4 sm:px-6">
        <h2 className="font-display text-3xl font-semibold text-pine">{t.categories}</h2>
        <div className="mt-5 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <a
              key={c}
              href="#/shop"
              className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-5 text-sm font-semibold hover:border-royal hover:text-royal"
            >
              {c}
            </a>
          ))}
        </div>
      </section>

    </>
  );
}

/* Slim, quiet trust strip — one row, small icons, no cards. */
function TrustStrip({ t }: { t: Record<string, string> }) {
  const items = [
    { icon: Banknote, label: t.trustCod },
    { icon: Truck, label: t.trustDelivery },
    { icon: ShieldCheck, label: t.trustFabric },
  ];
  return (
    <div className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-1 px-4 py-3 sm:justify-between sm:px-6">
        {items.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-2 text-xs font-semibold text-ink-soft">
            <item.icon size={15} className="text-royal" />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Product card / Shop ---------------- */

function ProductCard({
  t,
  lang,
  product,
  onAdd,
  added,
  badge,
}: {
  t: Record<string, string>;
  lang: Lang;
  product: Product;
  onAdd: (p: Product) => void;
  added: boolean;
  badge?: string;
}) {
  return (
    <article className="relative overflow-hidden rounded-2xl border border-line bg-white">
      {badge && (
        <span className="absolute left-3 top-3 z-10 rounded-full bg-accent px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow">
          {badge}
        </span>
      )}
      <a href={`#/product/${product.slug}`} className="block">
        <img
          src={product.image}
          alt={product.name}
          className="aspect-square w-full object-cover"
          loading="lazy"
        />
      </a>
      <div className="p-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-royal">{product.category}</p>
        <a href={`#/product/${product.slug}`}>
          <h3 className="mt-1 font-display text-xl font-semibold leading-snug text-pine">
            {lang === 'bn' ? product.nameBn : product.name}
          </h3>
        </a>
        <p className="mt-1 text-xs text-muted">{product.fabric}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="taka text-lg font-bold text-accent-deep">{formatTaka(product.price)}</p>
          <span className="rounded-full bg-stone px-2.5 py-1 text-[11px] font-semibold text-ink-soft">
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
            className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold"
          >
            {t.viewProduct}
          </a>
        </div>
      </div>
    </article>
  );
}

function Shop({
  t,
  lang,
  onAdd,
  added,
}: {
  t: Record<string, string>;
  lang: Lang;
  onAdd: (p: Product) => void;
  added: string;
}) {
  const [cat, setCat] = useState('all');
  const list = useMemo(
    () => (cat === 'all' ? PRODUCTS : PRODUCTS.filter((p) => p.category === cat)),
    [cat],
  );
  return (
    <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-8">
      <h1 className="font-display text-4xl font-semibold text-pine">{t.shopTitle}</h1>
      <p className="mt-2 text-muted">{t.shopSub}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button
          onClick={() => setCat('all')}
          className={`min-h-11 rounded-full px-5 text-sm font-semibold ${cat === 'all' ? 'bg-royal text-white' : 'border border-line bg-white'}`}
        >
          {t.allProducts}
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`min-h-11 rounded-full px-5 text-sm font-semibold ${cat === c ? 'bg-royal text-white' : 'border border-line bg-white'}`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
        {list.map((p) => (
          <ProductCard key={p.id} t={t} lang={lang} product={p} onAdd={onAdd} added={added === p.slug} />
        ))}
      </div>
    </section>
  );
}

/* ---------------- Product detail ---------------- */

function ProductDetail({
  t,
  lang,
  product,
  onAdd,
  whatsappNumber,
}: {
  t: Record<string, string>;
  lang: Lang;
  product: Product;
  onAdd: (p: Product, color: ProductColor, size: string, qty: number) => void;
  whatsappNumber: string;
}) {
  const [color, setColor] = useState(product.colors[0]);
  const [size, setSize] = useState(product.sizes[0]);
  const [qty, setQtyState] = useState(1);
  const [img, setImg] = useState(product.image);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    setColor(product.colors[0]);
    setSize(product.sizes[0]);
    setImg(product.image);
    setQtyState(1);
  }, [product]);

  const waSingle = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    `${lang === 'bn' ? 'Neyli Life — অর্ডার করতে চাই' : 'Neyli Life — I want to order'}\n• ${lang === 'bn' ? product.nameBn : product.name} (${lang === 'bn' ? color.nameBn : color.name}, ${size}) x ${qty} — ${formatTaka(product.price * qty)}\n${lang === 'bn' ? 'পেমেন্ট: ক্যাশ অন ডেলিভারি' : 'Payment: Cash on Delivery'}`,
  )}`;

  return (
    <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-8">
      <button onClick={() => go('shop')} className="inline-flex min-h-11 items-center gap-1 font-semibold text-pine">
        ← {t.backToShop}
      </button>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <div>
          <img src={img} alt={product.name} className="aspect-square w-full rounded-2xl object-cover" />
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {product.gallery.map((g, i) => (
              <button
                key={i}
                onClick={() => setImg(g)}
                className={`h-20 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${img === g ? 'border-royal' : 'border-line'}`}
              >
                <img src={g} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-royal">{product.category}</p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-pine sm:text-4xl">
            {lang === 'bn' ? product.nameBn : product.name}
          </h1>
          <p className="taka mt-3 text-2xl font-bold text-accent-deep">{formatTaka(product.price)}</p>
          <p className="mt-4 leading-relaxed text-ink-soft">
            {lang === 'bn' ? product.detailBn : product.detail}
          </p>
          <p className="mt-3 text-sm">
            <span className="font-semibold">{t.fabric}: </span>
            {lang === 'bn' ? product.fabricBn : product.fabric}
          </p>

          <div className="mt-6">
            <p className="text-sm font-semibold">{t.color}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {product.colors.map((c) => (
                <button
                  key={c.name}
                  onClick={() => {
                    setColor(c);
                    setImg(c.image);
                  }}
                  className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
                    color.name === c.name ? 'border-royal bg-royal-soft text-pine' : 'border-line bg-white'
                  }`}
                >
                  {lang === 'bn' ? c.nameBn : c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <p className="text-sm font-semibold">{t.size}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {product.sizes.map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  className={`min-h-11 min-w-12 rounded-full border px-4 text-sm font-semibold ${
                    size === s ? 'border-royal bg-royal-soft text-pine' : 'border-line bg-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <span className="text-sm font-semibold">{t.quantity}</span>
            <div className="flex items-center rounded-full border border-line bg-white">
              <button
                onClick={() => setQtyState(Math.max(1, qty - 1))}
                className="inline-flex min-h-11 min-w-11 items-center justify-center"
                aria-label="Decrease"
              >
                <Minus size={16} />
              </button>
              <span className="w-8 text-center font-bold">{qty}</span>
              <button
                onClick={() => setQtyState(qty + 1)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center"
                aria-label="Increase"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => {
                onAdd(product, color, size, qty);
                setAdded(true);
                setTimeout(() => setAdded(false), 1600);
              }}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-6 font-semibold text-white hover:bg-accent-deep"
            >
              {added ? <Check size={18} /> : <ShoppingBag size={18} />}
              {added ? (lang === 'bn' ? 'কার্টে যোগ হয়েছে' : 'Added to cart') : t.addToCart}
            </button>
            <a
              href={waSingle}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#1faa55] px-6 font-semibold text-white"
            >
              <MessageCircle size={18} /> {t.orderThis}
            </a>
          </div>
          <p className="mt-4 text-sm text-muted">
            {t.delivery}: {lang === 'bn' ? 'ঢাকার ভেতরে ৳৮০, বাইরে ৳১৩০' : '৳80 inside Dhaka, ৳130 outside'} · {t.cod}
          </p>
        </div>
      </div>

      <div className="mt-8">
        <h2 className="font-display text-2xl font-semibold text-pine">{t.featured}</h2>
        <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {PRODUCTS.filter((p) => p.id !== product.id)
            .slice(0, 4)
            .map((p) => (
              <ProductCard
                key={p.id}
                t={t}
                lang={lang}
                product={p}
                onAdd={(pp) => onAdd(pp, pp.colors[0], pp.sizes[0], 1)}
                added={false}
              />
            ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- How to order / Contact / Footer ---------------- */

function HowToOrder({ t }: { t: Record<string, string> }) {
  const steps = [
    { n: '১', en: '1', title: t.step1, text: t.step1Text },
    { n: '২', en: '2', title: t.step2, text: t.step2Text },
    { n: '৩', en: '3', title: t.step3, text: t.step3Text },
  ];
  return (
    <section id="how" className="bg-pine py-8 text-white md:py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="font-display text-3xl font-semibold">{t.howTitle}</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {steps.map((s) => (
            <div key={s.en} className="rounded-2xl border border-white/15 bg-white/5 p-6">
              <span className="font-display text-4xl text-accent-light">{s.n}</span>
              <h3 className="mt-3 text-lg font-bold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/75">{s.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ContactSection({ t, lang, site }: { t: Record<string, string>; lang: Lang; site: SiteSettings }) {
  return (
    <section id="contact" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-10">
      <h2 className="font-display text-3xl font-semibold text-pine">{t.contactTitle}</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <a href={`tel:${site.contactPhone}`} className="rounded-2xl border border-line bg-white p-5">
          <Phone size={20} className="text-royal" />
          <p className="mt-3 font-semibold">{t.callUs}</p>
          <p className="taka mt-1 text-lg font-bold">{site.contactPhone}</p>
        </a>
        <a href={`mailto:${site.contactEmail}`} className="rounded-2xl border border-line bg-white p-5">
          <Mail size={20} className="text-royal" />
          <p className="mt-3 font-semibold">{t.emailUs}</p>
          <p className="mt-1 break-all font-bold">{site.contactEmail}</p>
        </a>
        <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className="rounded-2xl border border-line bg-white p-5">
          <Facebook size={20} className="text-royal" />
          <p className="mt-3 font-semibold">{t.facebook}</p>
          <p className="mt-1 font-bold">facebook.com/neylilife</p>
        </a>
        <div className="rounded-2xl border border-line bg-white p-5">
          <Truck size={20} className="text-royal" />
          <p className="mt-3 font-semibold">{lang === 'bn' ? 'ঠিকানা' : 'Address'}</p>
          <p className="mt-1 font-bold">{site.shopAddress}</p>
        </div>
      </div>
    </section>
  );
}

function Footer({ t, lang, site }: { t: Record<string, string>; lang: Lang; site: SiteSettings }) {
  return (
    <footer className="bg-pine py-6 text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <img
            src="./assets/aistudio/nylilifeicon_for_dark_b_dd328533.svg"
            alt="Neyli Life"
            className="h-10 w-10"
          />
          <div>
            <p className="font-display text-2xl font-semibold">
              Neyli <span className="text-accent-light">Life</span>
            </p>
            <p className="text-sm text-white/70">
              {lang === 'bn' ? site.brandTaglineBn : site.brandTagline} —{' '}
              {lang === 'bn' ? 'ঢাকা, বাংলাদেশ' : 'Dhaka, Bangladesh'}
            </p>
          </div>
        </div>
        <div className="text-sm text-white/75">
          <p className="taka">{site.contactPhone} · {site.contactEmail}</p>
          <p className="mt-1">
            <a href={FACEBOOK_URL} target="_blank" rel="noreferrer" className="underline">
              facebook.com/neylilife
            </a>
            {lang === 'bn' ? ' · ক্যাশ অন ডেলিভারি' : ' · Cash on Delivery'}
          </p>
        </div>
      </div>
    </footer>
  );
}

/* ---------------- Cart drawer ---------------- */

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
  total,
  whatsappLink,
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
  total: number;
  whatsappLink: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <button aria-label="Close cart" onClick={onClose} className="absolute inset-0 bg-black/50" />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-stone shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-display text-2xl font-semibold text-pine">{t.yourCart}</h2>
          <button onClick={onClose} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-stone-dark" aria-label="Close">
            <X size={22} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {cart.length === 0 ? (
            <p className="py-10 text-center text-muted">{t.emptyCart}</p>
          ) : (
            <ul className="space-y-4">
              {cart.map((i) => (
                <li key={i.slug + i.color + i.size} className="flex gap-3 rounded-xl border border-line bg-white p-3">
                  <img src={i.image} alt={i.name} className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-snug">{lang === 'bn' ? i.nameBn : i.name}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {lang === 'bn' ? i.colorBn : i.color} · {i.size}
                    </p>
                    <p className="taka mt-1 font-bold">{formatTaka(i.price)}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex items-center rounded-full border border-line">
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
                        className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-red-700"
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
          <div className="border-t border-line bg-white px-5 py-4">
            <p className="text-sm font-semibold">{t.delivery}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                onClick={() => setDelivery('inside')}
                className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${delivery === 'inside' ? 'border-royal bg-royal-soft' : 'border-line'}`}
              >
                {t.deliveryInside}
              </button>
              <button
                onClick={() => setDelivery('outside')}
                className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${delivery === 'outside' ? 'border-royal bg-royal-soft' : 'border-line'}`}
              >
                {t.deliveryOutside}
              </button>
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt>{t.subtotal}</dt>
                <dd className="taka font-bold">{formatTaka(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>{t.delivery}</dt>
                <dd className="taka font-bold">{formatTaka(deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-base">
                <dt className="font-bold">{t.total}</dt>
                <dd className="taka font-bold text-accent-deep">{formatTaka(total)}</dd>
              </div>
            </dl>
            <a
              href={whatsappLink}
              target="_blank"
              rel="noreferrer"
              className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#1faa55] font-semibold text-white"
            >
              <MessageCircle size={18} /> {t.orderWhatsApp}
            </a>
            <a
              href={MESSENGER_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-2 flex min-h-12 items-center justify-center gap-2 rounded-full border border-line bg-white font-semibold"
            >
              <Facebook size={18} /> {t.orderMessenger}
            </a>
            <p className="mt-3 text-center text-xs text-muted">{t.noCard}</p>
          </div>
        )}
        {cart.length === 0 && (
          <div className="border-t border-line bg-white px-5 py-4">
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
