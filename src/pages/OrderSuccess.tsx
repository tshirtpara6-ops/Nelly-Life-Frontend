// Order success page — shown right after an order is placed.
// World-class confirmation, per Jaber's rules: the order number comes
// first (large + copyable), then what was ordered, the receipt, and ONE
// clear next step (track the order). Minimal text, beautiful and easy,
// mobile-first. All data comes from the server's PlacedOrder plus a
// snapshot of the cart taken at submit time (the cart is cleared on
// success, so the items shown here are that snapshot — never invented).
import { useState } from 'react';
import { Check, Copy, Package, Phone, Truck } from 'lucide-react';
import { formatTaka } from '../data/products';
import type { Lang } from '../i18n';
import type { CartItem } from '../lib/cart';
import { go } from '../lib/routing';
import type { PlacedOrder } from '../checkoutApi';
import { sizedImage } from '../lib/cloudinary';
import { formatTrackDate, translateDistrictLabel } from '../lib/trackOrder';

export default function OrderSuccess({
  t,
  lang,
  placed,
  items,
  submittedTotal,
  receiptFailed,
  receiptRetrying,
  onRetryReceipt,
}: {
  t: Record<string, string>;
  lang: Lang;
  placed: PlacedOrder;
  items: CartItem[] | null;
  submittedTotal: number | null;
  /** The post-order receipt fetch failed (2026-12-04, shop round):
      the numbers above come from the order itself, but the server
      receipt could not be fetched — say so, with a retry. */
  receiptFailed?: boolean;
  receiptRetrying?: boolean;
  onRetryReceipt?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(placed.orderCode);
    } catch {
      // Clipboard API unavailable (old browser / no permission) — fall
      // back to the classic select-and-copy.
      try {
        const ta = document.createElement('textarea');
        ta.value = placed.orderCode;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        /* Copy is a convenience only — the code stays visible. */
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const nextSteps = [
    { icon: Phone, label: t.successStep1 },
    { icon: Package, label: t.successStep2 },
    { icon: Truck, label: t.successStep3 },
  ];

  return (
    <section className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Success mark */}
      <div className="text-center">
        <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-royal text-white ring-8 ring-royal-soft dark:ring-[#0c63e5]/25">
          <Check size={36} strokeWidth={3} />
        </span>
        <h1 className="font-display mt-5 text-3xl font-semibold text-pine dark:text-[#f0f2ed] sm:text-4xl">
          {t.orderSuccess}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted dark:text-[#9aa0a6]">
          {t.orderSuccessSub}
        </p>
      </div>

      {/* Order code — large, copyable: the one thing the customer needs */}
      <div className="mt-8 rounded-2xl border border-line bg-white p-5 text-center shadow dark:border-[#2e3237] dark:bg-[#1d1f24] sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted dark:text-[#9aa0a6]">
          {t.orderCodeLabel}
        </p>
        <p className="mt-2 font-mono text-3xl font-bold tracking-wide text-pine dark:text-[#f0f2ed] sm:text-4xl">
          {placed.orderCode}
        </p>
        <button
          type="button"
          onClick={copyCode}
          className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-stone px-4 text-xs font-semibold text-pine transition-colors hover:border-royal hover:text-royal dark:border-[#2e3237] dark:bg-[#26292e] dark:text-[#f0f2ed] dark:hover:border-[#0c96fe] dark:hover:text-[#0c96fe]"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? t.successCopied : t.successCopyCode}
        </button>
        <p className="mt-4 text-xs leading-relaxed text-muted dark:text-[#9aa0a6]">{t.trackOrderHint}</p>
      </div>

      {/* What happens next — three quiet steps */}
      <div className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-sm dark:border-[#2e3237] dark:bg-[#1d1f24] sm:p-6">
        <p className="text-center text-xs font-semibold uppercase tracking-wider text-muted dark:text-[#9aa0a6]">
          {t.successNextTitle}
        </p>
        <ol className="mt-5 grid grid-cols-3 gap-3 sm:gap-4">
          {nextSteps.map((s, i) => (
            <li key={s.label} className="relative flex flex-col items-center text-center">
              {i < nextSteps.length - 1 && (
                <span
                  aria-hidden
                  className="absolute left-[calc(50%+22px)] top-[22px] hidden h-px w-[calc(100%-44px)] bg-line dark:bg-[#2e3237] sm:block"
                />
              )}
              <span className="relative grid h-11 w-11 place-items-center rounded-full bg-royal-soft text-royal dark:bg-[#0c63e5]/20 dark:text-[#0c96fe]">
                <s.icon className="h-5 w-5" />
              </span>
              <span className="mt-2 text-[11px] font-semibold leading-snug text-ink-soft dark:text-[#c9cdc4] sm:text-xs">
                {s.label}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {/* What was ordered (cart snapshot at submit time) */}
      {items && items.length > 0 && (
        <div className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-sm dark:border-[#2e3237] dark:bg-[#1d1f24] sm:p-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-royal dark:text-[#0c96fe]">
            {t.track_itemsHeading}
          </h2>
          <ul className="mt-4 divide-y divide-line dark:divide-[#2e3237]">
            {items.map((i) => (
              <li key={i.slug + i.color + i.size} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <img
                  src={sizedImage(i.image, 600)}
                  alt={lang === 'bn' ? i.nameBn : i.name}
                  className="h-14 w-14 shrink-0 rounded-lg border border-line bg-stone object-contain dark:border-[#2e3237] dark:bg-[#26292e]"
                  loading="lazy"
                  decoding="async"
                />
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
        </div>
      )}

      {/* Receipt — the server's authoritative numbers */}
      <div className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-sm dark:border-[#2e3237] dark:bg-[#1d1f24] sm:p-6">
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted dark:text-[#9aa0a6]">{t.subtotal}</dt>
            <dd className="taka font-bold">{formatTaka(placed.subtotal)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted dark:text-[#9aa0a6]">{t.deliveryFee}</dt>
            <dd className="taka font-bold">{formatTaka(placed.deliveryCharge)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-line pt-3 text-base dark:border-[#2e3237]">
            <dt className="font-bold">{t.orderTotalLabel}</dt>
            <dd className="taka font-bold text-royal-deep dark:text-royal-bright">{formatTaka(placed.totalAmount)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted dark:text-[#9aa0a6]">{t.paymentMethod}</dt>
            <dd className="font-semibold">
              {placed.paymentMethod === 'BKASH' ? t.payBkash : placed.paymentMethod === 'NAGAD' ? t.payNagad : t.payCOD}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted dark:text-[#9aa0a6]">{t.track_orderDateTitle}</dt>
            <dd className="font-semibold">{formatTrackDate(placed.createdAt, lang)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted dark:text-[#9aa0a6]">{t.track_districtLabel}</dt>
            <dd className="font-semibold">{translateDistrictLabel(placed.district, lang)}</dd>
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
        {/* Receipt fetch failed after a successful order (2026-12-04,
            shop round): the numbers above are the order's own, but the
            server receipt did not arrive — say so honestly, with a
            retry, instead of a silent empty/stale receipt. */}
        {receiptFailed && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 dark:border-amber-900 dark:bg-amber-950/40" role="alert">
            <p className="text-xs font-semibold leading-relaxed text-amber-800 dark:text-amber-300">{t.receiptFailed}</p>
            {onRetryReceipt && (
              <button
                type="button"
                onClick={onRetryReceipt}
                disabled={receiptRetrying === true}
                className="mt-2 inline-flex min-h-9 items-center rounded-full bg-royal px-4 text-xs font-bold text-white disabled:opacity-60"
              >
                {receiptRetrying ? t.resolvingProducts : t.tryAgain}
              </button>
            )}
          </div>
        )}
      </div>

      {/* One next step: track. One quiet way out: keep shopping. */}
      <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-center">
        <button
          onClick={() => go(`track-order?code=${encodeURIComponent(placed.orderCode)}`)}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-royal px-8 font-semibold text-white transition-colors hover:bg-[#0a54c4]"
        >
          {t.footerTrackOrder}
        </button>
        <button
          onClick={() => go('shop')}
          className="inline-flex min-h-12 items-center justify-center rounded-full border border-line bg-white px-8 font-semibold text-pine transition-colors hover:border-royal hover:text-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:text-[#f0f2ed] dark:hover:border-[#0c96fe] dark:hover:text-[#0c96fe]"
        >
          {t.backToShopBtn}
        </button>
      </div>
    </section>
  );
}
