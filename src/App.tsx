import { useState } from 'react';
import {
  Banknote,
  ChevronRight,
  Facebook,
  Instagram,
  Mail,
  Menu,
  Phone,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { STRINGS, type Lang } from './i18n';
import { useSiteSettings, VERCEL_URL, type SiteSettings } from './siteSettings';
import { FACEBOOK_URL, formatTaka, PRODUCTS, type Product } from './data/products';

/* ---------------------------------------------------------------------------
   Neyli Life — LIGHT GATEWAY (Cloudflare)
   This page is only the front door. It faithfully matches the ORIGINAL
   website's look (Google AI Assistant build): stone background #f4f5f2,
   1060px container, Cormorant Garamond display + Manrope sans + Noto Serif
   Bengali, white rounded-md cards with #dfe3e8 borders, the SVG wordmark,
   and a white footer. No cart, no shop page, no product detail, no
   checkout here — every action link opens the matching page on Vercel
   (https://nelly-life-six.vercel.app/), which serves the full storefront
   with the same hash routes (#/shop, #/product/<slug>).
   The wake-up logic + settings fetch live in siteSettings.ts and are
   untouched: on every visit the page quietly wakes Vercel and Render
   in the background while rendering instantly from built-in defaults.
--------------------------------------------------------------------------- */

const WORDMARK = './assets/aistudio/nylilifebg_for_light_b_7d91a838.svg';
const INSTAGRAM_URL = 'https://www.instagram.com/neyliilife';

const vercelShop = `${VERCEL_URL}#/shop`;
const vercelProduct = (slug: string) => `${VERCEL_URL}#/product/${slug}`;

export default function App() {
  const [lang, setLang] = useState<Lang>('bn');
  const [mobileNav, setMobileNav] = useState(false);
  const t = STRINGS[lang];

  // Live site settings from the admin (Render) — renders instantly from
  // built-in defaults, then upgrades in the background when the fetch lands.
  // This hook also fires the wake-up taps (Vercel + Render) on page load.
  const site = useSiteSettings();

  const announcement =
    site.announcementEnabled && (lang === 'bn' ? site.announcementTextBn : site.announcementTextEn);

  return (
    <div
      lang={lang}
      className="flex min-h-screen flex-col bg-[#f4f5f2] text-[#161a1d]"
    >
      {announcement && (
        <p className="bg-[#161a1d] px-4 py-2 text-center text-xs font-semibold tracking-wide text-white">
          {announcement}
        </p>
      )}
      <Header
        t={t}
        lang={lang}
        setLang={setLang}
        mobileNav={mobileNav}
        setMobileNav={setMobileNav}
      />
      <main className="flex-1">
        <Hero t={t} lang={lang} site={site} />
        <TrustStrip t={t} />
        <Featured t={t} lang={lang} />
      </main>
      <Footer t={t} lang={lang} site={site} />
    </div>
  );
}

/* ---------------- Header — original Navbar ---------------- */

function Header({
  t,
  lang,
  setLang,
  mobileNav,
  setMobileNav,
}: {
  t: Record<string, string>;
  lang: Lang;
  setLang: (l: Lang) => void;
  mobileNav: boolean;
  setMobileNav: (v: boolean) => void;
}) {
  // Every nav link opens Vercel; Contact scrolls to the footer on this page.
  const navLinks = [
    { label: t.home, href: VERCEL_URL, external: true },
    { label: t.shop, href: vercelShop, external: true },
    { label: t.contact, href: '#contact', external: false },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-[#dfe3e8] bg-[#ffffff]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1060px] items-center justify-between gap-2 px-4 sm:gap-8 sm:px-6">
        {/* Brand SVG wordmark (light asset), exactly as the original Navbar. */}
        <a
          href={VERCEL_URL}
          className="inline-flex shrink-0 items-center whitespace-nowrap"
          aria-label="Neyli Life"
        >
          <img src={WORDMARK} alt="Neyli Life" className="h-[18px] w-auto sm:h-7" />
        </a>

        <nav className="hidden items-center gap-2 text-sm font-medium text-[#4a5159] md:flex">
          {navLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="shrink-0 whitespace-nowrap rounded-md border border-transparent px-3 py-1.5 transition-colors hover:bg-[#eff2f5] hover:text-[#161a1d]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-md border border-[#dfe3e8] bg-[#f4f5f2] p-0.5 text-[11px] font-medium"
          >
            <button
              type="button"
              onClick={() => setLang('bn')}
              aria-pressed={lang === 'bn'}
              className={`h-8 cursor-pointer whitespace-nowrap rounded border px-2.5 transition-colors ${
                lang === 'bn'
                  ? 'border-transparent bg-[#0c63e5] font-semibold text-white'
                  : 'border-transparent text-[#4a5159] hover:bg-white hover:text-[#161a1d]'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              aria-pressed={lang === 'en'}
              className={`h-8 cursor-pointer whitespace-nowrap rounded border px-2.5 transition-colors ${
                lang === 'en'
                  ? 'border-transparent bg-[#0c63e5] font-semibold text-white'
                  : 'border-transparent text-[#4a5159] hover:bg-white hover:text-[#161a1d]'
              }`}
            >
              English
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileNav(!mobileNav)}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-[#dfe3e8] bg-[#ffffff] text-[#161a1d] md:hidden"
            aria-label="Menu"
          >
            {mobileNav ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileNav && (
        <div className="border-t border-[#dfe3e8] bg-[#ffffff] px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {navLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setMobileNav(false)}
                className="flex h-11 items-center rounded-md border border-transparent px-3 text-sm font-medium text-[#3d444a] transition-colors hover:bg-[#eff2f5] hover:text-[#161a1d]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}

/* ---------------- Hero — one big image only, no text on it ---------------- */

function Hero({ t, lang, site }: { t: Record<string, string>; lang: Lang; site: SiteSettings }) {
  const hero = PRODUCTS[0];
  // The one and only main hero — FabriLife model, as Jaber approved:
  // ONLY the big image, no headline, no tagline, no text on the image.
  // The image comes from Site Settings (uploaded in the admin); without
  // one it falls back to the first product photo. The button label comes
  // from Settings too. Both buttons open Vercel.
  const heroImg = site.heroImageUrl || hero.gallery[0];
  const button = lang === 'bn' ? site.heroButtonBn : site.heroButtonEn;
  return (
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
          href={vercelShop}
          className="inline-flex min-h-9 items-center justify-center rounded-full bg-[#161a1d]/90 px-5 text-xs font-semibold tracking-[0.12em] text-white backdrop-blur transition-colors hover:bg-[#161a1d]"
        >
          {button}
        </a>
        <a
          href={VERCEL_URL}
          className="inline-flex min-h-9 items-center justify-center rounded-full bg-white/90 px-5 text-xs font-semibold tracking-[0.12em] text-[#161a1d] backdrop-blur transition-colors hover:bg-white"
        >
          {t.viewCollection}
        </a>
      </div>
    </section>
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
    <div className="border-b border-[#dfe3e8] bg-white">
      <div className="mx-auto flex max-w-[1060px] flex-wrap items-center justify-center gap-x-8 gap-y-1 px-4 py-3 sm:justify-between sm:px-6">
        {items.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-2 text-xs font-semibold text-[#3d444a]">
            <item.icon size={15} className="text-[#056dc4]" />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Featured — original ProductCard style ---------------- */

function Featured({ t, lang }: { t: Record<string, string>; lang: Lang }) {
  return (
    <section className="mx-auto max-w-[1060px] px-4 py-6 sm:px-6 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ea580c]">{t.only5}</p>
          <h2 className="mt-2 font-display text-3xl font-medium text-[#161a1d] sm:text-4xl">
            {t.featured}
          </h2>
          <p className="mt-2 text-sm text-[#636b73]">{t.featuredSub}</p>
        </div>
        <a
          href={vercelShop}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[#056dc4]"
        >
          {t.viewAll5} <ChevronRight size={18} />
        </a>
      </div>
      {/* Small featured row: 3 products, exactly like the original cards.
          Each card opens its product page on Vercel. */}
      <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
        {PRODUCTS.slice(0, 3).map((p) => (
          <ProductCard key={p.id} lang={lang} product={p} />
        ))}
      </div>
    </section>
  );
}

/* Original ProductCard: white rounded-md border, square image, name +
   price only, whole card is a link. Hover border in Jaber's royal blue
   (the original used teal #03E6D5; Jaber ruled out teal). */
function ProductCard({ lang, product }: { lang: Lang; product: Product }) {
  return (
    <a
      href={vercelProduct(product.slug)}
      className="group block transition-transform duration-200 hover:-translate-y-0.5"
    >
      <div className="overflow-hidden rounded-md border border-[#dfe3e8] bg-[#ffffff] transition-colors duration-200 group-hover:border-[#0c63e5]">
        <img
          src={product.image}
          alt={lang === 'bn' ? product.nameBn : product.name}
          loading="lazy"
          decoding="async"
          className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
      <div className="mt-3 flex flex-col gap-1">
        <h3 className="truncate text-sm font-medium text-[#161a1d] transition-colors group-hover:text-[#056dc4]">
          {lang === 'bn' ? product.nameBn : product.name}
        </h3>
        <div className="flex items-baseline gap-2 text-sm tabular-nums">
          <span className="font-mono text-[#3d444a]">{formatTaka(product.price)}</span>
        </div>
      </div>
    </a>
  );
}

/* ---------------- Footer — original Footer, slimmed ---------------- */

function Footer({ t, lang, site }: { t: Record<string, string>; lang: Lang; site: SiteSettings }) {
  return (
    <footer id="contact" className="border-t border-[#dfe3e8] bg-[#ffffff] text-[#636b73]">
      <div className="mx-auto max-w-[1060px] px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:items-center">
          {/* Brand wordmark */}
          <div>
            <a href={VERCEL_URL} className="inline-flex items-center" aria-label="Neyli Life">
              <img src={WORDMARK} alt="Neyli Life" className="h-7 w-auto" />
            </a>
            <p className="mt-3 text-xs leading-relaxed">
              {lang === 'bn' ? site.brandTaglineBn : site.brandTagline}
            </p>
          </div>

          {/* Contact — phone number shown as plain text; ordering happens on the full site. */}
          <div className="space-y-1 text-xs">
            <a
              href={`tel:${site.contactPhone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#3d444a] transition-colors hover:text-[#056dc4]"
            >
              <Phone className="h-3.5 w-3.5 text-[#056dc4]" />
              <span>{site.contactPhone}</span>
            </a>
            <div>
              <a
                href={`mailto:${site.contactEmail}`}
                className="inline-flex items-center gap-1.5 text-[#3d444a] transition-colors hover:text-[#056dc4]"
              >
                <Mail className="h-3.5 w-3.5 text-[#056dc4]" />
                <span>{site.contactEmail}</span>
              </a>
            </div>
            <p className="pt-1 text-[11px]">{site.shopAddress}</p>
          </div>

          {/* Social */}
          <div className="flex items-center gap-3">
            <a
              href={FACEBOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#dfe3e8] bg-[#f8f9f6] text-[#3d444a] transition-colors hover:border-[#0c63e5] hover:bg-[#0c63e5]/10 hover:text-[#056dc4]"
            >
              <Facebook className="h-4 w-4" />
            </a>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#dfe3e8] bg-[#f8f9f6] text-[#3d444a] transition-colors hover:border-[#0c63e5] hover:bg-[#0c63e5]/10 hover:text-[#056dc4]"
            >
              <Instagram className="h-4 w-4" />
            </a>
          </div>

          {/* Payment + main-site link */}
          <div className="text-xs text-[#3d444a] lg:text-right">
            <p className="text-[11px] tabular-nums">{t.cod}</p>
            <p className="mt-2">
              <a href={vercelShop} className="font-semibold text-[#056dc4] hover:underline">
                {t.mainSite} →
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
