// Product detail page — extracted from App.tsx (2026-11-30,
// performance pass) so it can be lazy-loaded; the code itself is
// unchanged, including the always-4-cell thumbnail strip.
import { useEffect, useRef, useState } from 'react';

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

import {
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { formatTaka, visibleProducts, type Product, type ProductColor } from '../data/products';
import type { Lang } from '../i18n';
import type { SiteSettings } from '../siteSettings';
import type { LiveCatalogue } from '../liveProducts';
import { go } from '../lib/routing';
import { MAX_QTY_PER_LINE } from '../lib/cart';
import { discountOf, ProductCard, swatchStyle } from '../lib/productUi';
import { sizedImage } from '../lib/cloudinary';

export default function ProductDetail({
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
  // Which related card was just added (P3-18): the related grid's
  // `added` must reflect the real added state, not a hard-coded false.
  const [addedSlug, setAddedSlug] = useState('');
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
  // Gallery (P3-13): colour images join the gallery, so switching colour
  // can never desync the counter/ring (the old gallery.indexOf(img) fell
  // back to 0 when a colour image was not in the gallery). Built-in
  // products already carry their colour image in the gallery, so for
  // them this changes nothing.
  const baseGallery = product.gallery.length > 0 ? product.gallery : [product.image];
  const gallery = [...new Set([...baseGallery, ...product.colors.map((c) => c.image)])];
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
            <img src={sizedImage(img, 1000)} alt={product.name} className="aspect-square w-full object-contain" decoding="async" />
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
                  <img src={sizedImage(g, 600)} alt="" className="h-full w-full object-contain" loading="lazy" decoding="async" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Buy box — Apple step-by-step order: title, price, options,
            quantity + live total, buttons, trust. */}
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-royal dark:text-[#0c96fe]">{lang === 'bn' ? product.categoryBn : product.category}</p>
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
                onAdd={(pp) => {
                  onAdd(pp, pp.colors[0], pp.sizes[0], 1);
                  setAddedSlug(pp.slug);
                  window.setTimeout(() => setAddedSlug(''), 1600);
                }}
                added={addedSlug === p.slug}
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
            <img src={sizedImage(img, 600)} alt="" className="h-11 w-11 shrink-0 rounded-lg bg-stone object-contain dark:bg-[#26292e]" loading="lazy" decoding="async" />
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
