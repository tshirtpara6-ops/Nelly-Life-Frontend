// Checkout page — redesigned 2026-12-02 (মায়া) to the FabriLife-model
// research: single page, guest-only, numbered sections, large payment
// radio cards, one orange confirm button with the total inside, sticky
// summary (collapsible on mobile). ALL checkout logic is unchanged —
// validation, delivery-fee rules, payment enable flags, resolve/place
// flow, demo-mode behaviour, price-drift warnings. Only the JSX
// presentation changed, plus two display-only states (summaryOpen,
// copied) that never touch order data.
import { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy, Lock, ShoppingBag } from 'lucide-react';
import { formatTaka } from '../data/products';
import type { Lang } from '../i18n';
import type { SiteSettings } from '../siteSettings';
import { freeDeliveryActive } from '../siteSettings';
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
import OrderSuccess from './OrderSuccess';

function SectionHead({ n, title }: { n: string; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-royal text-xs font-bold text-white">
        {n}
      </span>
      <h2 className="font-display text-xl font-semibold text-pine dark:text-[#f0f2ed]">{title}</h2>
    </div>
  );
}

export default function CheckoutView({
  t,
  lang,
  cart,
  site,
  settingsLoaded,
  settingsCached,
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
  // True only once FRESH settings have landed (siteSettings.ts). While
  // false, site.developerMode is still the OFF default — resolving the
  // cart now would wrongly refuse every demo line as "not ready".
  settingsLoaded: boolean;
  // True when a previous good settings fetch is cached (2026-12-04,
  // shop round): cached values are real admin values, so checkout may
  // proceed on them with an honest "server waking" note while the
  // fresh fetch keeps retrying in the background — a down server no
  // longer blocks ordering forever.
  settingsCached: boolean;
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
  // Cart snapshot at submit time (same reason as submittedTotal): the
  // cart is cleared on success, so the success page shows this snapshot
  // — the items actually ordered, never invented.
  const [submittedItems, setSubmittedItems] = useState<CartItem[] | null>(null);
  // Receipt fetch state (2026-12-04, shop round): the old code ran
  // fetchConfirmation().catch(() => null) and threw the result away,
  // so a failed receipt left the success page silent. The phone that
  // placed the order is kept so the receipt can be retried from the
  // success page.
  const [receiptFailed, setReceiptFailed] = useState(false);
  const [receiptRetrying, setReceiptRetrying] = useState(false);
  const [receiptPhone, setReceiptPhone] = useState('');
  // Display-only: mobile summary collapsed by default; "copied" tick
  // for the bKash/Nagad number. Neither touches order data.
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [copied, setCopied] = useState(false);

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
      // Demo order refused server-side: the preview token is gone
      // (expired / revoked / dev mode toggled off) — the product is
      // fine, the mode is off. Say that honestly, not "order failed".
      if (m.includes('preview token')) return t.demoModeOff;
    }
    return t.errOrderFailed;
  };

  // A new cart clears any earlier price warning (P2-2).
  useEffect(() => {
    setPriceWarnings([]);
    setPriceAck(false);
  }, [cart]);

  // Copy the bKash/Nagad destination number (display-only).
  const copyPayNumber = async () => {
    if (!payNumber) return;
    try {
      await navigator.clipboard.writeText(payNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* Clipboard unavailable — the number stays visible to type. */
    }
  };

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
    // Settings still in flight (cold Render) with NOTHING cached:
    // site.developerMode is still the OFF default, so resolving now
    // would wrongly refuse every demo line as "not ready" (2026-12-03).
    // The button is disabled until settings land; this guard covers
    // Enter-key submits. With CACHED settings (2026-12-04, shop round)
    // the order proceeds on the cached values instead — the server is
    // still waking, and the fresh fetch keeps retrying behind it.
    if (!settingsLoaded && !settingsCached) {
      setError(t.serverWaking);
      return;
    }
    if (cart.length === 0) {
      setError(t.errEmptyCart);
      return;
    }
    if (name.trim().length < 2) {
      failField('co-name', 'name', t.errName);
      return;
    }
    // Bangladeshi mobile: 01XXXXXXXXX, or 8801XXXXXXXXX (P3-5).
    // NOTE (2026-12-03, +880 bug): the country code DROPS the leading
    // 0 — a real +880 number is 88016… (13 digits), never 88001…
    // (14 digits). The old pattern /^(?:880)?01…/ demanded 88001…,
    // so every +880/880 number was rejected here with errPhone even
    // though the server would have accepted it. Non-digits (+, space,
    // -) are stripped first, so +88016… and 88016… both pass.
    const phoneDigits = phone.replace(/\D/g, '');
    if (!/^(?:01[3-9]\d{8}|8801[3-9]\d{8})$/.test(phoneDigits)) {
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
      // Same +880 fix as the customer phone above: 8801[3-9]… (13
      // digits), never 88001… — a +880 sender number drops the 0.
      if (!/^(?:01[3-9]\d{8}|8801[3-9]\d{8})$/.test(senderDigits)) {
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
    // Mode is OFF (reason 'demo', rendered in its own honest block
    // below — never as "product not ready").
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
    setSubmittedItems(cart);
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
      setReceiptPhone(phone.trim());
      // Stash the checkout phone for Track Order (H-P2-9): the Track Order
      // page prefills it from here — never in the URL. Key shared with
      // TrackOrderPage: 'neyli-track-phone'. localStorage (2026-12-04,
      // shop round), not sessionStorage — the old session store emptied
      // Track Order in a new tab.
      try {
        localStorage.setItem('neyli-track-phone', phone.trim());
      } catch {
        /* Private mode — Track Order will just ask for the number. */
      }
      // Best-effort: fetch the public receipt for the confirmation view.
      // The server requires the registered phone (P1-2) — without it the
      // call 404s and simply returns null. (2026-12-04, shop round): the
      // result is no longer thrown away — a failed receipt shows an
      // honest "did not arrive, try again" note with a retry on the
      // success page, instead of a silent empty/stale receipt.
      fetchConfirmation(order.orderCode, phone.trim())
        .then((receipt) => {
          if (!receipt) setReceiptFailed(true);
        })
        .catch(() => setReceiptFailed(true));
    } catch (err) {
      setError(mapOrderError(err));
    } finally {
      setBusy('idle');
    }
  }

  if (placed) {
    const retryReceipt = () => {
      if (!receiptPhone || receiptRetrying) return;
      setReceiptRetrying(true);
      fetchConfirmation(placed.orderCode, receiptPhone)
        .then((receipt) => {
          if (receipt) setReceiptFailed(false);
        })
        .catch(() => {
          /* Still failed — the note stays, the customer can retry again. */
        })
        .finally(() => setReceiptRetrying(false));
    };
    return (
      <OrderSuccess
        t={t}
        lang={lang}
        placed={placed}
        items={submittedItems}
        submittedTotal={submittedTotal}
        receiptFailed={receiptFailed}
        receiptRetrying={receiptRetrying}
        onRetryReceipt={retryReceipt}
      />
    );
  }

  if (cart.length === 0) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-stone text-muted dark:bg-[#26292e] dark:text-[#9aa0a6]">
          <ShoppingBag size={28} />
        </span>
        <p className="mt-5 text-lg font-semibold">{t.emptyCart}</p>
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
  // product — each group gets its own honest message. A 'demo' line is
  // NOT a missing product either (2026-12-03): the product is ready,
  // Developer Mode is OFF (dead/expired token, or toggled off) — it
  // gets its own block saying exactly that, never "প্রস্তুত নয়".
  const missingUnreachable = missing.filter((m) => m.reason === 'unreachable');
  const missingOption = missing.filter((m) => m.reason === 'color-not-in-admin' || m.reason === 'size-not-in-admin');
  const missingDemo = missing.filter((m) => m.reason === 'demo');
  const missingGone = missing.filter(
    (m) => m.reason !== 'unreachable' && m.reason !== 'color-not-in-admin' && m.reason !== 'size-not-in-admin' && m.reason !== 'demo',
  );

  // Total at the warned (admin) prices (P2-2): the shop total plus the
  // per-line drift. The delivery fee is assumed unchanged; the
  // confirmation shows the server's authoritative numbers.
  const adjustedTotal = priceWarnings.reduce((sum, w) => {
    const line = cart.find((c) => c.slug === w.slug);
    return sum + (w.adminPrice - w.cartPrice) * (line ? line.qty : 1);
  }, total);
  // The amount inside the confirm button: the warned total while a price
  // drift is showing, otherwise the shop total.
  const displayTotal = priceWarnings.length > 0 ? adjustedTotal : total;
  // Free-delivery progress (Settings only): how much more for free.
  // Hidden entirely when the switch is OFF (Jaber, 2026-12-02).
  const freeRemaining = freeDeliveryActive(site) ? Math.max(0, site.freeDeliveryMin - subtotal) : 0;
  const freeProgress = freeDeliveryActive(site)
    ? Math.min(100, Math.round((subtotal / site.freeDeliveryMin) * 100))
    : 100;

  const inputCls =
    'min-h-12 w-full rounded-xl border border-line bg-white px-4 text-sm outline-none transition focus:border-royal focus:ring-2 focus:ring-royal/15 dark:border-[#2e3237] dark:bg-[#1d1f24] dark:focus:border-[#0c96fe]';
  const sectionCls =
    'rounded-3xl border border-line bg-white p-5 shadow-sm dark:border-[#2e3237] dark:bg-[#1d1f24] sm:p-6';
  const fieldErr = (key: string) =>
    fieldErrors[key] ? (
      <p className="mt-1.5 text-xs font-semibold text-red-700 dark:text-red-400">{fieldErrors[key]}</p>
    ) : null;
  // Brand colour of the radio dot when a payment method is selected.
  const payDot = (m: 'COD' | 'BKASH' | 'NAGAD') =>
    m === 'BKASH' ? 'bg-[#e2136e]' : m === 'NAGAD' ? 'bg-[#f6921e]' : 'bg-royal';

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-12">
      <button onClick={() => go('shop')} className="inline-flex min-h-11 items-center gap-1 font-semibold text-pine dark:text-[#f0f2ed]">
        ← {t.backToShop}
      </button>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold text-pine dark:text-[#f0f2ed] sm:text-4xl">{t.checkoutTitle}</h1>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-royal-soft px-3 py-1.5 text-xs font-bold text-royal-deep dark:bg-[#0c63e5]/20 dark:text-[#0c96fe]">
          <Lock size={13} />
          {t.secureCheckout}
        </span>
      </div>

      <div className="mt-6 flex flex-col gap-6 lg:grid lg:grid-cols-[1fr_380px] lg:gap-8">
        <form onSubmit={handleSubmit} className="min-w-0 space-y-5">
          {/* ১ · Contact */}
          <section className={sectionCls} aria-label={t.coContact}>
            <SectionHead n={lang === 'bn' ? '১' : '1'} title={t.coContact} />
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="co-name" className="text-sm font-semibold">{t.fullName}</label>
                <input id="co-name" value={name} onChange={(e) => { setName(e.target.value); clearFieldErr('name'); }} placeholder={t.fullNamePh} className={`${inputCls} mt-2`} autoComplete="name" />
                {fieldErr('name')}
              </div>
              <div>
                <label htmlFor="co-phone" className="text-sm font-semibold">{t.phone}</label>
                <input id="co-phone" value={phone} onChange={(e) => { setPhone(e.target.value); clearFieldErr('phone'); }} placeholder={t.phonePh} inputMode="tel" className={`${inputCls} mt-2`} autoComplete="tel" />
                {fieldErr('phone')}
              </div>
            </div>
          </section>

          {/* ২ · Shipping address */}
          <section className={sectionCls} aria-label={t.coShipping}>
            <SectionHead n={lang === 'bn' ? '২' : '2'} title={t.coShipping} />
            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="co-address" className="text-sm font-semibold">{t.addressLabel}</label>
                <textarea id="co-address" value={address} onChange={(e) => { setAddress(e.target.value); clearFieldErr('address'); }} placeholder={t.addressPh} rows={3} className={`${inputCls} mt-2 py-3`} />
                {fieldErr('address')}
              </div>
              <div>
                <label htmlFor="co-district" className="text-sm font-semibold">{t.districtLabel}</label>
                <input id="co-district" value={district} onChange={(e) => { setDistrict(e.target.value); clearFieldErr('district'); }} placeholder={t.districtPh} className={`${inputCls} mt-2`} />
                {fieldErr('district')}
              </div>
              <div>
                <p className="text-sm font-semibold">{t.deliveryZone}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'inside', label: t.insideDhaka, fee: site.deliveryChargeInside },
                      { key: 'outside', label: t.outsideDhaka, fee: site.deliveryChargeOutside },
                    ] as const
                  ).map((z) => (
                    <button
                      key={z.key}
                      type="button"
                      onClick={() => setDelivery(z.key)}
                      aria-pressed={delivery === z.key}
                      className={`min-h-14 rounded-2xl border px-3 py-2.5 text-center transition ${
                        delivery === z.key
                          ? 'border-royal bg-royal-soft dark:border-[#0c96fe] dark:bg-[#0c63e5]/20'
                          : 'border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]'
                      }`}
                    >
                      <span className="block text-sm font-semibold">{z.label}</span>
                      <span className="taka mt-0.5 block text-xs text-muted dark:text-[#9aa0a6]">{formatTaka(z.fee)}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="co-notes" className="text-sm font-semibold">{t.orderNotes}</label>
                <textarea id="co-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t.orderNotesPh} rows={2} className={`${inputCls} mt-2 py-3`} />
              </div>
            </div>
          </section>

          {/* ৩ · Payment */}
          <section className={sectionCls} aria-label={t.coPayment}>
            <SectionHead n={lang === 'bn' ? '৩' : '3'} title={t.coPayment} />
            <div className="mt-5 space-y-2.5">
              {(
                [
                  { key: 'COD', label: t.payCOD, sub: t.payCODSub, badge: t.payCODBadge },
                  { key: 'BKASH', label: t.payBkash, sub: t.payBkashSub, badge: '' },
                  { key: 'NAGAD', label: t.payNagad, sub: t.payNagadSub, badge: '' },
                ] as const
              )
                .filter((m) => showPayment(m.key))
                .map((m) => {
                  // bKash/Nagad with no destination number set in Settings
                  // cannot be ordered (P1-16) — the option stays disabled
                  // until Jaber sets the real number.
                  const noNumber = m.key !== 'COD' && !payNumberFor(m.key);
                  const selected = payment === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      disabled={noNumber}
                      aria-pressed={selected}
                      onClick={() => setPayment(m.key)}
                      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        selected
                          ? 'border-royal bg-royal-soft ring-1 ring-royal dark:border-[#0c96fe] dark:bg-[#0c63e5]/20'
                          : 'border-line bg-white dark:border-[#2e3237] dark:bg-[#1d1f24]'
                      }`}
                    >
                      <span
                        className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                          selected ? 'border-royal dark:border-[#0c96fe]' : 'border-line dark:border-[#2e3237]'
                        }`}
                      >
                        {selected && <span className={`h-2.5 w-2.5 rounded-full ${payDot(m.key)}`} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          {m.label}
                          {m.badge && (
                            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-deep">
                              {m.badge}
                            </span>
                          )}
                        </span>
                        {m.sub && <span className="mt-0.5 block text-xs text-muted dark:text-[#9aa0a6]">{m.sub}</span>}
                      </span>
                    </button>
                  );
                })}
            </div>
            {/* Shown only when the SELECTED method has no number set
                (P3-14) — a COD order must not warn about bKash/Nagad. */}
            {payment !== 'COD' && !payNumberFor(payment) && (
              <p className="mt-3 text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">{t.paymentNumberNotSet}</p>
            )}
            {payment !== 'COD' && (
              <div className="mt-4 rounded-2xl border border-line bg-stone p-4 dark:border-[#2e3237] dark:bg-[#26292e]">
                {payNumber ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm">
                      <span className="font-semibold">{payment === 'BKASH' ? 'bKash' : 'Nagad'}: </span>
                      <span className="taka font-mono font-bold">{payNumber}</span>
                    </p>
                    <button
                      type="button"
                      onClick={copyPayNumber}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-xs font-semibold dark:border-[#2e3237] dark:bg-[#1d1f24]"
                    >
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                      {copied ? t.copiedLabel : t.copyNumber}
                    </button>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-[#b45309] dark:text-[#fbbf24]">{t.paymentNumberNotSet}</p>
                )}
                {payInstructions && <p className="mt-2 text-xs leading-relaxed text-muted dark:text-[#9aa0a6]">{payInstructions}</p>}
                <p className="mt-2 flex items-start gap-1.5 text-xs font-semibold leading-relaxed text-pine dark:text-[#f0f2ed]">
                  <Lock size={12} className="mt-0.5 shrink-0" />
                  {t.paySafety}
                </p>
                <div className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="co-sender" className="text-sm font-semibold">{t.senderNumber}</label>
                    <input id="co-sender" value={senderNumber} onChange={(e) => { setSenderNumber(e.target.value); clearFieldErr('sender'); }} placeholder={t.senderNumberPh} inputMode="tel" className={`${inputCls} mt-1.5`} />
                    {fieldErr('sender')}
                  </div>
                  <div>
                    <label htmlFor="co-trx" className="text-sm font-semibold">{t.transactionId}</label>
                    <input id="co-trx" value={transactionId} onChange={(e) => { setTransactionId(e.target.value); clearFieldErr('trx'); }} placeholder={t.transactionIdPh} className={`${inputCls} mt-1.5`} />
                    {fieldErr('trx')}
                  </div>
                </div>
              </div>
            )}
          </section>

          {missingUnreachable.length > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40" role="alert">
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
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40" role="alert">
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
          {missingDemo.length > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40" role="alert">
              <p className="font-semibold text-red-800 dark:text-red-300">{t.demoModeOffTitle}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700 dark:text-red-200">
                {missingDemo.map((m) => (
                  <li key={m.slug}>{lang === 'bn' ? cart.find((c) => c.slug === m.slug)?.nameBn ?? m.name : m.name}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-red-700 dark:text-red-200">{t.demoModeOff}</p>
            </div>
          )}
          {missingGone.length > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40" role="alert">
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
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/40" role="alert">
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
            <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300" role="alert">
              {error}
            </p>
          )}
          {/* While settings are still in flight the button waits:
              submitting now would judge demo lines with the OFF
              default and flash a false "not ready" (2026-12-03). The
              button enables the moment fresh settings land — on a cold
              server that is when it wakes, usually well under a minute.
              With CACHED settings (2026-12-04, shop round) it enables
              on the cached values instead, with an honest note — the
              fresh fetch keeps retrying behind it. */}
          {busy === 'resolving' && (
            <p className="text-sm text-muted dark:text-[#9aa0a6]">{t.resolvingProducts}</p>
          )}
          {!settingsLoaded && !settingsCached && (
            <p className="text-sm text-muted dark:text-[#9aa0a6]">{t.resolvingProducts} {t.serverWaking}</p>
          )}
          {!settingsLoaded && settingsCached && (
            <p className="text-sm font-semibold text-[#b45309] dark:text-[#fbbf24]">{t.cachedSettingsNote}</p>
          )}
          <button
            type="submit"
            disabled={busy !== 'idle' || (!settingsLoaded && !settingsCached)}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-accent px-6 py-4 text-base font-bold text-white shadow-lg shadow-accent/25 transition hover:bg-accent-deep disabled:opacity-60"
          >
            <Lock size={18} />
            {busy === 'idle' ? (
              <>
                {t.placeOrder} · <span className="taka">{formatTaka(displayTotal)}</span>
              </>
            ) : busy === 'resolving' ? (
              t.resolvingProducts
            ) : (
              t.placingOrder
            )}
          </button>
          {/* The button total is only an estimate (2026-12-04, shop
              round): the server applies the authoritative delivery /
              free-delivery numbers, so the confirmation can differ. */}
          <p className="text-center text-xs text-muted dark:text-[#9aa0a6]">{t.estimateTotalNote}</p>
          <p className="text-center text-xs text-muted dark:text-[#9aa0a6]">{t.trustLine}</p>
        </form>

        {/* Order summary — first on mobile (collapsible), sticky rail on desktop */}
        <aside className="order-first h-fit rounded-3xl border border-line bg-white p-5 shadow-sm dark:border-[#2e3237] dark:bg-[#1d1f24] lg:order-none lg:sticky lg:top-24">
          <button
            type="button"
            onClick={() => setSummaryOpen((v) => !v)}
            aria-expanded={summaryOpen}
            className="flex w-full items-center justify-between gap-3 lg:cursor-default"
          >
            <span className="font-semibold">{t.orderSummary}</span>
            <span className="flex items-center gap-2">
              <span className="taka text-sm font-bold text-royal-deep dark:text-royal-bright">{formatTaka(total)}</span>
              <ChevronDown size={18} className={`transition-transform lg:hidden ${summaryOpen ? 'rotate-180' : ''}`} />
            </span>
          </button>
          <div className={summaryOpen ? 'mt-4' : 'mt-4 hidden lg:block'}>
            <ul className="space-y-3">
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
              {freeDelivery ? (
                <p className="text-xs font-semibold text-[#15803d] dark:text-[#86efac]">✓ {t.freeDeliveryApplied}</p>
              ) : (
                freeDeliveryActive(site) &&
                subtotal > 0 && (
                  <div className="pt-1">
                    <p className="text-xs text-muted dark:text-[#9aa0a6]">
                      {lang === 'bn'
                        ? `আর ${formatTaka(freeRemaining)} অর্ডার করলে ডেলিভারি ফ্রি`
                        : `Add ${formatTaka(freeRemaining)} more for free delivery`}
                    </p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-dark dark:bg-[#26292e]">
                      <div className="h-full rounded-full bg-royal" style={{ width: `${freeProgress}%` }} />
                    </div>
                  </div>
                )
              )}
              <div className="flex justify-between border-t border-line pt-2 text-base dark:border-[#2e3237]">
                <dt className="font-bold">{t.total}</dt>
                <dd className="taka font-bold text-royal-deep dark:text-royal-bright">{formatTaka(total)}</dd>
              </div>
              {/* The summary total is only an estimate (2026-12-04, shop
                  round): the server confirms the final total. */}
              <p className="mt-1.5 text-xs leading-relaxed text-muted dark:text-[#9aa0a6]">{t.estimateTotalNote}</p>
            </dl>
            <p className="mt-4 rounded-xl bg-[#f0fdf4] px-3 py-2.5 text-xs font-semibold leading-relaxed text-[#15803d] dark:bg-[#14532d]/40 dark:text-[#86efac]">
              {t.deliveryPromise}
            </p>
            <p className="mt-3 text-xs leading-relaxed text-muted dark:text-[#9aa0a6]">{t.noCard}</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
