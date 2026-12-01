// Checkout page — extracted from App.tsx (2026-11-30, performance
// pass) so it can be lazy-loaded; the code itself is unchanged.
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { formatTaka } from '../data/products';
import type { Lang } from '../i18n';
import type { SiteSettings } from '../siteSettings';
import type { CartItem } from '../lib/cart';
import { go } from '../lib/routing';
import {
  fetchConfirmation,
  placeOrder,
  resolveCartItems,
  type MissingItem,
  type PlacedOrder,
  type PriceWarning,
} from '../checkoutApi';
import { sizedImage } from '../lib/cloudinary';

export default function CheckoutView({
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
  // Price drift (P2-2): lines whose admin price moved after the customer
  // added them. Shown BEFORE the order is placed; the customer taps
  // Place Order a second time to continue at the new prices.
  const [priceWarnings, setPriceWarnings] = useState<PriceWarning[]>([]);
  const [priceAck, setPriceAck] = useState(false);
  // Inline field errors (P2-12): one message per offending field, shown
  // under it, alongside the banner.
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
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

  // A new cart clears any earlier price warning (P2-2).
  useEffect(() => {
    setPriceWarnings([]);
    setPriceAck(false);
  }, [cart]);

  // Validation failure (P2-12): banner + inline error under the field +
  // scroll/focus the first invalid field.
  const failField = (id: string, key: string, msg: string) => {
    setError(msg);
    setFieldErrors({ [key]: msg });
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    (el as HTMLElement | null)?.focus?.();
  };
  const clearFieldErr = (key: string) =>
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setMissing([]);
    if (busy !== 'idle') return;
    if (cart.length === 0) {
      setError(t.errEmptyCart);
      return;
    }
    if (name.trim().length < 2) {
      failField('co-name', 'name', t.errName);
      return;
    }
    // Bangladeshi mobile: 01XXXXXXXXX, or 8801XXXXXXXXX (P3-5).
    const phoneDigits = phone.replace(/\D/g, '');
    if (!/^(?:880)?01[3-9]\d{8}$/.test(phoneDigits)) {
      failField('co-phone', 'phone', t.errPhone);
      return;
    }
    if (address.trim().length < 5) {
      failField('co-address', 'address', t.errAddress);
      return;
    }
    // District is required for BOTH zones now (P2-14): the server decides
    // the fee from the district string, and Dhaka orders need the area too.
    if (!district.trim()) {
      failField('co-district', 'district', t.errDistrict);
      return;
    }
    // No destination number, no bKash/Nagad order (P1-16) — belt and
    // braces behind the disabled buttons below.
    if (payment !== 'COD' && !payNumberFor(payment)) {
      setError(t.paymentNumberNotSet);
      return;
    }
    // Payment details (P2-3, server contract): TrxID must be exactly 10
    // letters/digits; the sender number must be a valid BD mobile.
    // Non-empty alone is not enough — a typo'd TrxID used to sail
    // through to the server.
    if (payment !== 'COD') {
      const senderDigits = senderNumber.replace(/\D/g, '');
      if (!/^(?:880)?01[3-9]\d{8}$/.test(senderDigits)) {
        failField(
          'co-sender',
          'sender',
          lang === 'bn'
            ? 'সঠিক bKash/Nagad নম্বর দিন (01XXXXXXXXX)।'
            : 'Enter a valid bKash/Nagad number (01XXXXXXXXX).',
        );
        return;
      }
      if (!/^[A-Za-z0-9]{10}$/.test(transactionId.trim())) {
        failField(
          'co-trx',
          'trx',
          lang === 'bn'
            ? 'ট্রানজাকশন আইডি ঠিক ১০টি অক্ষর/সংখ্যা হতে হবে।'
            : 'Transaction ID must be exactly 10 letters or digits.',
        );
        return;
      }
    }

    // 1) Resolve admin product/variant IDs at runtime — never fake IDs.
    // Demo lines are refused inside resolveCartItems while Developer
    // Mode is OFF (reason 'demo', rendered in the "gone" group below).
    setBusy('resolving');
    const { items, missing: miss, priceWarnings: warns } = await resolveCartItems(cart, site.developerMode);
    if (miss.length > 0) {
      setMissing(miss);
      setPriceWarnings([]);
      setBusy('idle');
      return;
    }
    // Price drift (P2-2): warn BEFORE the order is placed, and stop
    // here — the customer taps Place Order again to continue at the
    // new prices (priceAck). The confirmation still shows the server's
    // authoritative numbers.
    if (warns.length > 0 && !priceAck) {
      setPriceWarnings(warns);
      setPriceAck(true);
      setBusy('idle');
      return;
    }

    // 2) Place the order on the website's own API.
    setBusy('placing');
    setSubmittedTotal(total);
    try {
      // The district string stays as before for display; the delivery
      // ZONE now rides along explicitly (P1-2) so the server charges
      // the toggle's zone instead of re-pricing from the string.
      const districtValue = delivery === 'inside' ? `Inside Dhaka (${district.trim()})` : `Outside Dhaka (${district.trim()})`;
      const order = await placeOrder({
        customerName: name.trim(),
        customerPhone: phone.trim(),
        deliveryAddress: address.trim(),
        district: districtValue,
        deliveryZone: delivery,
        paymentMethod: payment,
        senderNumber: payment === 'COD' ? undefined : senderNumber.trim(),
        transactionId: payment === 'COD' ? undefined : transactionId.trim(),
        orderNotes: notes.trim() || undefined,
        items,
      });
      // The confirmation below shows the SERVER's numbers (authoritative);
      // the shop-side total above is only an estimate — the server applies
      // the free-delivery threshold, so the two can differ (P3-9: the old
      // comment claiming otherwise was wrong).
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
  // neither unreachable nor an option problem falls in the "gone" group
  // — including 'demo' (a demo line blocked while Developer Mode is OFF).
  const missingUnreachable = missing.filter((m) => m.reason === 'unreachable');
  const missingOption = missing.filter((m) => m.reason === 'color-not-in-admin' || m.reason === 'size-not-in-admin');
  const missingGone = missing.filter(
    (m) => m.reason !== 'unreachable' && m.reason !== 'color-not-in-admin' && m.reason !== 'size-not-in-admin',
  );

  // Total at the warned (admin) prices (P2-2): the shop total plus the
  // per-line drift. The delivery fee is assumed unchanged; the
  // confirmation shows the server's authoritative numbers.
  const adjustedTotal = priceWarnings.reduce((sum, w) => {
    const line = cart.find((c) => c.slug === w.slug);
    return sum + (w.adminPrice - w.cartPrice) * (line ? line.qty : 1);
  }, total);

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
            <input id="co-name" value={name} onChange={(e) => { setName(e.target.value); clearFieldErr('name'); }} placeholder={t.fullNamePh} className={`${inputCls} mt-2`} autoComplete="name" />
            {fieldErrors.name && <p className="mt-1.5 text-xs font-semibold text-red-700 dark:text-red-400">{fieldErrors.name}</p>}
          </div>
          <div>
            <label htmlFor="co-phone" className="text-sm font-semibold">{t.phone}</label>
            <input id="co-phone" value={phone} onChange={(e) => { setPhone(e.target.value); clearFieldErr('phone'); }} placeholder={t.phonePh} inputMode="tel" className={`${inputCls} mt-2`} autoComplete="tel" />
            {fieldErrors.phone && <p className="mt-1.5 text-xs font-semibold text-red-700 dark:text-red-400">{fieldErrors.phone}</p>}
          </div>
          <div>
            <label htmlFor="co-address" className="text-sm font-semibold">{t.addressLabel}</label>
            <textarea id="co-address" value={address} onChange={(e) => { setAddress(e.target.value); clearFieldErr('address'); }} placeholder={t.addressPh} rows={3} className={`${inputCls} mt-2 py-3`} />
            {fieldErrors.address && <p className="mt-1.5 text-xs font-semibold text-red-700 dark:text-red-400">{fieldErrors.address}</p>}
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
            <input id="co-district" value={district} onChange={(e) => { setDistrict(e.target.value); clearFieldErr('district'); }} placeholder={t.districtPh} className={`${inputCls} mt-2`} />
            {fieldErrors.district && <p className="mt-1.5 text-xs font-semibold text-red-700 dark:text-red-400">{fieldErrors.district}</p>}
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
            {/* Shown only when the SELECTED method has no number set
                (P3-14) — a COD order must not warn about bKash/Nagad. */}
            {payment !== 'COD' && !payNumberFor(payment) && (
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
                    <input id="co-sender" value={senderNumber} onChange={(e) => { setSenderNumber(e.target.value); clearFieldErr('sender'); }} placeholder={t.senderNumberPh} inputMode="tel" className={`${inputCls} mt-1.5`} />
                    {fieldErrors.sender && <p className="mt-1.5 text-xs font-semibold text-red-700 dark:text-red-400">{fieldErrors.sender}</p>}
                  </div>
                  <div>
                    <label htmlFor="co-trx" className="text-sm font-semibold">{t.transactionId}</label>
                    <input id="co-trx" value={transactionId} onChange={(e) => { setTransactionId(e.target.value); clearFieldErr('trx'); }} placeholder={t.transactionIdPh} className={`${inputCls} mt-1.5`} />
                    {fieldErrors.trx && <p className="mt-1.5 text-xs font-semibold text-red-700 dark:text-red-400">{fieldErrors.trx}</p>}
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
          {/* Price drift (P2-2): shown BEFORE the order is placed — which
              item changed, old → new price, and the new total. Tapping
              Place Order again continues at the new prices. */}
          {priceWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/40" role="alert">
              <p className="font-semibold text-amber-800 dark:text-amber-300">
                {lang === 'bn' ? 'দাম আপডেট হয়েছে' : 'Prices have been updated'}
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-700 dark:text-amber-200">
                {priceWarnings.map((w) => (
                  <li key={w.slug}>
                    {lang === 'bn' ? cart.find((c) => c.slug === w.slug)?.nameBn ?? w.name : w.name}
                    {': '}
                    <span className="taka line-through">{formatTaka(w.cartPrice)}</span>
                    {' → '}
                    <span className="taka font-bold">{formatTaka(w.adminPrice)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
                {lang === 'bn'
                  ? `নতুন মোট: ${formatTaka(adjustedTotal)} — আবার অর্ডার করুন চাপলে নতুন দামে অর্ডার হবে।`
                  : `New total: ${formatTaka(adjustedTotal)} — tap Place Order again to continue at the new prices.`}
              </p>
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
            {busy === 'idle' ? t.placeOrder : busy === 'resolving' ? t.resolvingProducts : t.placingOrder}
          </button>
        </form>

        {/* Order summary */}
        <aside className="h-fit rounded-2xl border border-line bg-white p-5 dark:border-[#2e3237] dark:bg-[#1d1f24] lg:sticky lg:top-24">
          <h2 className="font-semibold">{t.orderSummary}</h2>
          <ul className="mt-4 space-y-3">
            {cart.map((i) => (
              <li key={i.slug + i.color + i.size} className="flex items-center gap-3">
                <img src={sizedImage(i.image, 600)} alt={i.name} className="h-14 w-14 shrink-0 rounded-lg bg-stone object-contain dark:bg-[#26292e]" loading="lazy" decoding="async" />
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
              <dd className="taka font-bold">{freeDelivery ? formatTaka(0) : formatTaka(deliveryFee)}</dd>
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
