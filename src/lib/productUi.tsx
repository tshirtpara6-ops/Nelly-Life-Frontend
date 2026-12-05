// Shared product UI — moved out of App.tsx (2026-11-30, performance
// pass) so the lazy-loaded product page can use the card without
// pulling the whole app bundle in. Markup and logic unchanged.
import type { CSSProperties } from 'react';
import { Check, ShoppingBag, Truck } from 'lucide-react';
import { colorHex, formatTaka, isDemoFiller, type Product, type ProductColor } from '../data/products';
import type { Lang } from '../i18n';
import type { SiteSettings } from '../siteSettings';
import { freeDeliveryActive } from '../siteSettings';
import { sizedImage } from './cloudinary';
import { isFullySoldOut } from './availability';

export function discountOf(p: Product): { pct: number; save: number } | null {
  if (!p.compareAt || p.compareAt <= p.price) return null;
  return {
    pct: Math.round((1 - p.price / p.compareAt) * 100),
    save: p.compareAt - p.price,
  };
}

/** Swatch background for a colour option: the curated true-colour hex
    when the name maps to one, otherwise the colour's own photo cropped
    into the dot — always the true colour, never a guessed one. */
export function swatchStyle(c: ProductColor): CSSProperties {
  const hex = colorHex(c.name);
  if (hex) return { backgroundColor: hex };
  return { backgroundImage: `url(${c.image})`, backgroundSize: 'cover', backgroundPosition: 'center' };
}

export function ProductCard({
  t,
  lang,
  product,
  onAdd,
  added,
  addedDetail,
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
  /** Which colour/size the quick-add just put in the cart (2026-12-04,
      shop round): the card must say so — a silent first-colour pick
      can order the wrong colour. Shown only while `added` is true. */
  addedDetail?: { color: string; colorBn: string; size: string };
  demoNote: boolean;
  badge?: string;
  layout: 'home' | 'shop';
  site: SiteSettings;
}) {
  const disc = discountOf(product);
  // Fully sold out (রূপ, 2026-12-02): no colour has a live size, so
  // the quick-add is disabled and shows "শেষ" in the same greyed
  // language as the product page's sold-out sizes — it can never add
  // a dead size.
  const soldOut = isFullySoldOut(product);
  // Demo filler (2026-12-03): no admin record, never orderable — the
  // quick-add shows "শীঘ্রই আসছে" instead of any buy path, in both
  // layouts, so a filler can never reach checkout and surprise the
  // customer with "প্রস্তুত নয়". The 5 built-in demos are NOT
  // fillers and keep their quick-add.
  const filler = isDemoFiller(product);
  // Lasting "not yet" mark (2026-12-04, shop round): a built-in demo
  // product in live mode has inert buttons, but the old card showed no
  // lasting mark — only a 2.5s note after a tap. Fillers already carry
  // their "শীঘ্রই আসছে" button, so they need no second mark.
  const demoNotYet = product.demo === true && !site.developerMode && !filler;
  // "Free Delivery" tag — only when the switch is ON and this product
  // alone reaches the free-delivery threshold (subtotal-based; 4 of the
  // 5 do today) OR the product itself is flagged free-delivery in admin
  // (Jaber, 2026-12-02). Either way the product ships free on its own.
  const freeDeliveryTag =
    freeDeliveryActive(site) &&
    (product.freeDelivery === true || product.price >= site.freeDeliveryMin);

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
            src={sizedImage(product.image, 600)}
            alt={product.name}
            className="aspect-square w-full object-contain"
            loading="lazy"
            decoding="async"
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
            <p className="taka text-base font-bold text-royal-deep dark:text-royal-bright">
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
            {filler ? (
              <button
                disabled
                aria-label={t.comingSoon}
                className="inline-flex h-9 shrink-0 cursor-not-allowed items-center justify-center rounded-full border border-line bg-stone px-3 text-xs font-bold text-muted/60 opacity-60 dark:border-[#2e3237] dark:bg-[#26292e] dark:text-[#9aa0a6]/60"
              >
                {t.comingSoon}
              </button>
            ) : soldOut ? (
              <button
                disabled
                aria-label={t.soldOutShort}
                className="inline-flex h-9 shrink-0 cursor-not-allowed items-center justify-center rounded-full border border-line bg-stone px-3 text-xs font-bold text-muted/60 opacity-60 dark:border-[#2e3237] dark:bg-[#26292e] dark:text-[#9aa0a6]/60"
              >
                {t.soldOutShort}
              </button>
            ) : (
              <button
                onClick={() => onAdd(product)}
                aria-label={t.addToCart}
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${
                  added ? 'bg-[#059669]' : 'bg-ink hover:bg-pine dark:bg-[#f0f2ed] dark:text-[#161a1d] dark:hover:bg-white'
                }`}
              >
                {added ? <Check size={17} /> : <ShoppingBag size={17} />}
              </button>
            )}
          </div>
          {added && addedDetail && (
            <p className="mt-2 text-xs font-semibold text-[#15803d] dark:text-[#86efac]">
              {lang === 'bn'
                ? `যোগ হয়েছে: ${addedDetail.colorBn} · ${addedDetail.size}`
                : `Added: ${addedDetail.color} · ${addedDetail.size}`}
            </p>
          )}
          {demoNotYet && (
            <p className="mt-2 text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">{t.notYetAvailable}</p>
          )}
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
          src={sizedImage(product.image, 600)}
          alt={product.name}
          className="aspect-square w-full object-contain"
          loading="lazy"
          decoding="async"
        />
      </a>
      <div className="p-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-royal dark:text-[#0c96fe]">{lang === 'bn' ? product.categoryBn : product.category}</p>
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
          <p className="taka text-sm font-bold text-royal-deep dark:text-royal-bright">{formatTaka(product.price)}</p>
          <span className="rounded-full bg-stone px-2.5 py-1 text-[11px] font-semibold text-ink-soft dark:bg-[#26292e] dark:text-[#c9cdc4]">
            {product.sizes.join(' · ')}
          </span>
        </div>
        <div className="mt-4 flex gap-2">
          <button
            onClick={() => onAdd(product)}
            disabled={soldOut || filler}
            aria-label={filler ? t.comingSoon : soldOut ? t.soldOutShort : t.addToCart}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold ${
              soldOut || filler
                ? 'cursor-not-allowed border border-line bg-stone text-muted/60 opacity-60 dark:border-[#2e3237] dark:bg-[#26292e] dark:text-[#9aa0a6]/60'
                : 'bg-accent text-white hover:bg-accent-deep'
            }`}
          >
            {added ? <Check size={16} /> : <ShoppingBag size={16} />}
            {added ? (lang === 'bn' ? 'যোগ হয়েছে' : 'Added') : filler ? t.comingSoon : soldOut ? t.soldOutShort : t.addToCart}
          </button>
          <a
            href={`#/product/${product.slug}`}
            className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold dark:border-[#2e3237]"
          >
            {t.viewProduct}
          </a>
        </div>
        {added && addedDetail && (
          <p className="mt-3 text-xs font-semibold text-[#15803d] dark:text-[#86efac]">
            {lang === 'bn'
              ? `যোগ হয়েছে: ${addedDetail.colorBn} · ${addedDetail.size}`
              : `Added: ${addedDetail.color} · ${addedDetail.size}`}
          </p>
        )}
        {demoNotYet && (
          <p className="mt-3 text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">{t.notYetAvailable}</p>
        )}
        {demoNote && (
          <p className="mt-3 text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">
            {lang === 'bn' ? 'এই পণ্যটি এখনো পাওয়া যাচ্ছে না' : 'Not available yet'}
          </p>
        )}
      </div>
    </article>
  );
}
