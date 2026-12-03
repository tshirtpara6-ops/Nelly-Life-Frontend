// Track Order — customer page on the SHOP (Vercel), not Render.
// Ported from the admin storefront (admin-settings-work/src/pages/
// TrackOrderPage.tsx). Footer links used to point at Render's
// /track-order, which 302s to /secure-admin (Render is admin-only),
// so every footer link landed on staff sign-in. This page lives on
// the shop origin now (#/track-order) and talks to Render only through
// the /api/orders/track + /cancel endpoints (CORS live).
//
// The shop has no device token of its own, so the device-based
// "recent orders" section is intentionally left out — verification is
// order code + the mobile number used at checkout, exactly as the
// server requires (phone must match; wrong phone → 404, no hint
// whether the code exists). No WhatsApp anywhere.
//
// DESIGN (রূপ, 2026-12-02 — Jaber's rules): status first, then the
// order. Lookup = one quiet card, no subtitle, no privacy paragraph,
// no repeated heading. Result = one big status word + a clean
// progress line, then items, delivery and history — nothing else.
// No unnecessary text anywhere on this page.

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import type { Lang } from '../i18n';
import { CHECKOUT_PHONE_STORAGE_KEY } from '../checkoutApi';
import { formatTaka } from '../data/products';
import { sizedImage } from '../lib/cloudinary';
import {
  cancelTrackedOrder,
  formatTrackDate,
  trackOrderByPhone,
  translateDistrictLabel,
  type CustomerTrackedOrder,
  type OrderStatus,
} from '../lib/trackOrder';

const TIMELINE_STEPS: readonly OrderStatus[] = [
  'NEW',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
];

const inputCls =
  'min-h-12 w-full rounded-lg border border-line bg-white px-4 text-sm outline-none focus:border-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:focus:border-[#0c96fe]';

const cardCls =
  'rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6 dark:border-[#2e3237] dark:bg-[#1d1f24]';

/** Bangladeshi mobile: 01[3-9] + 8 digits, with or without the 880
    country code (8801[3-9]…). NOTE (2026-12-03, +880 bug): a real +880
    number DROPS the leading 0 — +88016… (13 digits), never 88001…
    (14 digits). The old code stripped 3 digits off 880… numbers,
    leaving '1612345678' (no leading 0), so every +880/880 number
    failed here. Same pattern as CheckoutView: accept 01… or 8801… */
function isValidBdPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return /^(?:01[3-9]\d{8}|8801[3-9]\d{8})$/.test(digits);
}

function statusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'CONFIRMED':
      return 'border-[#0C96FE]/70 bg-[#0C96FE]/10 text-[#056DC4] dark:text-[#7FBFFF]';
    case 'PROCESSING':
      return 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300';
    case 'SHIPPED':
      return 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300';
    case 'DELIVERED':
      return 'border-[#7FBFFF] bg-[#0C96FE]/10 text-[#056DC4] dark:text-[#7FBFFF]';
    case 'CANCELLED':
      return 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300';
    case 'RETURNED':
      return 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300';
    default:
      return 'border-line bg-stone text-ink-soft dark:border-[#2e3237] dark:bg-[#26292e] dark:text-[#c9cdc4]';
  }
}

function stepIcon(step: OrderStatus) {
  switch (step) {
    case 'SHIPPED':
      return Truck;
    case 'DELIVERED':
      return CheckCircle2;
    case 'PROCESSING':
      return Package;
    case 'CONFIRMED':
      return ShieldCheck;
    default:
      return Clock;
  }
}

export function TrackOrderPage({
  t,
  lang,
  initialOrderCode = '',
}: {
  t: Record<string, string>;
  lang: Lang;
  initialOrderCode?: string;
}) {
  const [orderCodeInput, setOrderCodeInput] = useState(initialOrderCode);
  const [phoneInput, setPhoneInput] = useState('');
  const [loading, setLoading] = useState(false);
  // Render free sleeps — after a few seconds of waiting, show the
  // "server waking" hint (same pattern as checkout's serverWaking).
  const [waking, setWaking] = useState(false);
  const wakingTimerRef = useRef<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [trackedOrder, setTrackedOrder] = useState<CustomerTrackedOrder | null>(null);
  const [verifiedPhone, setVerifiedPhone] = useState('');
  const [actionToken, setActionToken] = useState('');

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  // The selected reason is stored as an INDEX into presetReasons, not
  // the translated string: after a BN→EN switch the old string matched
  // no option (blank select) and the "Other" check compared across
  // languages. An index stays valid in every language.
  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);
  const [customReason, setCustomReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelSuccess, setCancelSuccess] = useState('');

  const presetReasons = [
    t.track_reason1,
    t.track_reason2,
    t.track_reason3,
    t.track_reason4,
    t.track_reason5,
  ].filter(Boolean);

  const autoFilledRef = useRef('');

  useEffect(() => {
    if (initialOrderCode && autoFilledRef.current !== initialOrderCode) {
      autoFilledRef.current = initialOrderCode;
      setOrderCodeInput(initialOrderCode);
    }
  }, [initialOrderCode]);

  // Prefill the phone from the checkout that just placed this order
  // (placeOrder stashes it in sessionStorage on success — never in the
  // URL, since the Track Order button passes only ?code=). Runs once.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(CHECKOUT_PHONE_STORAGE_KEY);
      if (saved && isValidBdPhone(saved)) setPhoneInput(saved);
    } catch {
      // storage unavailable — the field just stays empty
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () => () => {
      if (wakingTimerRef.current !== null) window.clearTimeout(wakingTimerRef.current);
    },
    [],
  );

  const statusLabel = (s: OrderStatus) => t[`track_status_${s}`] || s;
  const stepLabel = (s: OrderStatus) => t[`track_step_${s}`] || s;

  const handleVerifyAndTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setCancelSuccess('');

    const code = orderCodeInput.trim().toUpperCase();
    const phone = phoneInput.trim();
    if (!code || !phone) {
      setErrorMsg(t.track_errMissing);
      return;
    }
    if (!isValidBdPhone(phone)) {
      setErrorMsg(t.track_errInvalidPhone);
      return;
    }

    setLoading(true);
    setWaking(false);
    wakingTimerRef.current = window.setTimeout(() => setWaking(true), 3000);
    try {
      const { order, actionToken: token } = await trackOrderByPhone(code, phone);
      setTrackedOrder(order);
      setActionToken(token);
      setVerifiedPhone(phone);
      setOrderCodeInput(order.orderCode);
      // The stashed checkout phone has done its job — clear it so a
      // later lookup for a different order isn't prefilled with a stale
      // number.
      try {
        sessionStorage.removeItem(CHECKOUT_PHONE_STORAGE_KEY);
      } catch {
        // storage unavailable — nothing to clear
      }
    } catch (err) {
      const kind = err instanceof Error ? err.message : 'not-found';
      setErrorMsg(
        kind === 'rate-limited'
          ? t.track_errRateLimited
          : kind === 'validation'
            ? t.track_errMissing
            : kind === 'network'
              ? t.track_errNetwork
              : t.track_errNotFound,
      );
    } finally {
      if (wakingTimerRef.current !== null) {
        window.clearTimeout(wakingTimerRef.current);
        wakingTimerRef.current = null;
      }
      setWaking(false);
      setLoading(false);
    }
  };

  const handleConfirmCustomerCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedOrder || cancelling) return;
    setCancelError('');

    const selectedReason = presetReasons[selectedPresetIdx] ?? '';
    const isOther = selectedPresetIdx === presetReasons.length - 1;
    const finalReason = customReason.trim()
      ? isOther
        ? customReason.trim()
        : `${selectedReason} — ${customReason.trim()}`
      : isOther
        ? ''
        : selectedReason;

    if (finalReason.trim().length < 3) {
      setCancelError(t.track_errReasonRequired);
      return;
    }

    setCancelling(true);
    try {
      const updated = await cancelTrackedOrder(
        trackedOrder.orderCode,
        verifiedPhone,
        actionToken,
        finalReason.trim(),
      );
      setTrackedOrder(updated);
      setActionToken('');
      setCancelModalOpen(false);
      setCustomReason('');
      setCancelSuccess(t.track_cancelSuccessNotice);
    } catch (err) {
      const kind = err instanceof Error ? err.message : 'network';
      if (kind === 'session-expired') {
        // The 15-minute action token is gone: close the modal and return
        // to the lookup form with the code (and phone) still prefilled,
        // so the customer just taps verify again — no dead end, no
        // re-verify path hidden inside a still-open modal.
        setCancelModalOpen(false);
        setCancelError('');
        setCancelSuccess('');
        setActionToken('');
        setTrackedOrder(null);
        setOrderCodeInput(trackedOrder.orderCode);
        setErrorMsg(t.track_errSessionExpired);
        return;
      }
      setCancelError(
        kind === 'rate-limited'
          ? t.track_errRateLimited
          : kind === 'shipped'
            ? t.track_shippedBlockedDesc
            : kind === 'delivered'
              ? t.track_deliveredBlockedDesc
              : kind === 'cancelled'
                ? t.track_errAlreadyCancelled
                : kind === 'reason-required'
                  ? t.track_errReasonRequired
                  : t.track_errNetwork,
      );
      if (kind === 'shipped') {
        setTrackedOrder((prev) =>
          prev ? { ...prev, orderStatus: 'SHIPPED', canCancel: false, cancellationBlockedReason: 'SHIPPED' } : prev,
        );
      }
      if (kind === 'delivered') {
        setTrackedOrder((prev) =>
          prev ? { ...prev, orderStatus: 'DELIVERED', canCancel: false, cancellationBlockedReason: 'DELIVERED' } : prev,
        );
      }
      if (kind === 'cancelled') {
        setTrackedOrder((prev) =>
          prev ? { ...prev, orderStatus: 'CANCELLED', canCancel: false, cancellationBlockedReason: 'CANCELLED' } : prev,
        );
      }
    } finally {
      setCancelling(false);
    }
  };

  const resetLookup = () => {
    setTrackedOrder(null);
    setActionToken('');
    setVerifiedPhone('');
    setErrorMsg('');
    setCancelSuccess('');
    setCancelError('');
  };

  const localizedDistrict = trackedOrder
    ? translateDistrictLabel(trackedOrder.district, lang)
    : '';
  const activeStepIndex = trackedOrder
    ? TIMELINE_STEPS.indexOf(trackedOrder.orderStatus)
    : -1;
  const showStepper =
    trackedOrder !== null &&
    trackedOrder.orderStatus !== 'CANCELLED' &&
    trackedOrder.orderStatus !== 'RETURNED';

  return (
    <div
      className={
        trackedOrder
          ? 'mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12'
          : 'mx-auto max-w-xl px-4 py-12 sm:px-6 sm:py-16'
      }
    >
      {!trackedOrder ? (
        <>
          <div className="mb-7 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-royal-soft text-royal dark:bg-[#0c96fe]/15 dark:text-[#0c96fe]">
              <Package className="h-6 w-6" />
            </span>
            <h1 className="font-display mt-4 text-3xl font-semibold text-pine dark:text-[#f0f2ed] sm:text-4xl">
              {t.track_heading}
            </h1>
          </div>

          <section className={cardCls}>
            <form onSubmit={handleVerifyAndTrack} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-soft dark:text-[#c9cdc4]">
                  {t.track_orderIdLabel}
                </label>
                <input
                  type="text"
                  value={orderCodeInput}
                  onChange={(e) => setOrderCodeInput(e.target.value)}
                  placeholder={t.track_orderIdPlaceholder}
                  autoComplete="off"
                  className={`${inputCls} font-mono uppercase placeholder:normal-case`}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-soft dark:text-[#c9cdc4]">
                  {t.track_phoneLabel}
                </label>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={t.track_phonePlaceholder}
                  autoComplete="tel"
                  className={`${inputCls} font-mono`}
                />
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-royal px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0a54c4] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Search className="h-4 w-4" />
                <span>{loading ? t.track_verifyingBtn : t.track_verifyBtn}</span>
              </button>

              {loading && waking && (
                <p className="text-center text-[11px] leading-relaxed text-muted dark:text-[#9aa0a6]">
                  {t.serverWaking}
                </p>
              )}
            </form>
          </section>
        </>
      ) : (
        <div className="space-y-6">
          {cancelSuccess && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#0C96FE]/70 bg-[#0C96FE]/10 px-4 py-3 text-xs text-ink dark:border-[#0c96fe]/50 dark:bg-[#0c96fe]/10 dark:text-[#f0f2ed]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-royal dark:text-[#0c96fe]" />
              <span>{cancelSuccess}</span>
            </div>
          )}

          {/* Status hero — order code, one big status word, progress */}
          <section className={cardCls}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] text-muted dark:text-[#9aa0a6]">{t.track_orderIdTitle}</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <h2 className="font-mono text-2xl font-semibold text-pine dark:text-[#f0f2ed]">
                    {trackedOrder.orderCode}
                  </h2>
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium ${statusBadgeClass(trackedOrder.orderStatus)}`}
                  >
                    {statusLabel(trackedOrder.orderStatus)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={resetLookup}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-3.5 text-xs font-medium text-ink-soft transition-colors hover:border-royal hover:text-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:text-[#c9cdc4] dark:hover:border-[#0c96fe] dark:hover:text-[#0c96fe]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{t.track_checkAnother}</span>
              </button>
            </div>

            <p className="font-display mt-5 text-2xl font-semibold leading-snug text-pine dark:text-[#f0f2ed] sm:text-[28px]">
              {statusLabel(trackedOrder.orderStatus)}
            </p>
            <p className="mt-1.5 text-xs text-muted dark:text-[#9aa0a6]">
              {formatTrackDate(trackedOrder.createdAt, lang)} ·{' '}
              {t[`track_pay_${trackedOrder.paymentMethod}`]} ·{' '}
              {t[`track_payStatus_${trackedOrder.paymentStatus}`]}
            </p>
            {trackedOrder.refundStatus === 'PENDING' && (
              <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                {t.track_refundPendingNotice}
              </p>
            )}
            {trackedOrder.refundStatus === 'REFUNDED' && (
              <p className="mt-2 text-xs font-medium text-royal dark:text-[#0c96fe]">
                {t.track_refundCompletedNotice}
              </p>
            )}

            {showStepper && (
              <>
                {/* Desktop / tablet: horizontal progress line */}
                <div className="mt-8 hidden sm:block">
                  <div className="flex items-start">
                    {TIMELINE_STEPS.map((step, idx) => {
                      const completed = activeStepIndex >= idx;
                      const current = activeStepIndex === idx;
                      const StepIcon = stepIcon(step);
                      const leftDone = idx > 0 && activeStepIndex >= idx;
                      const rightDone = activeStepIndex > idx;
                      return (
                        <div key={step} className="flex flex-1 flex-col items-center">
                          <div className="flex w-full items-center">
                            <span
                              className={`h-px flex-1 ${leftDone ? 'bg-royal' : 'bg-line dark:bg-[#2e3237]'} ${idx === 0 ? 'opacity-0' : ''}`}
                            />
                            <span
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                                current
                                  ? 'bg-royal text-white ring-4 ring-royal/15'
                                  : completed
                                    ? 'bg-royal text-white'
                                    : 'border border-line bg-stone text-muted dark:border-[#2e3237] dark:bg-[#26292e] dark:text-[#9aa0a6]'
                              }`}
                            >
                              {completed && !current ? (
                                <Check className="h-4 w-4" />
                              ) : (
                                <StepIcon className="h-4 w-4" />
                              )}
                            </span>
                            <span
                              className={`h-px flex-1 ${rightDone ? 'bg-royal' : 'bg-line dark:bg-[#2e3237]'} ${idx === TIMELINE_STEPS.length - 1 ? 'opacity-0' : ''}`}
                            />
                          </div>
                          <span
                            className={`mt-2.5 text-center text-[11px] leading-tight ${
                              current
                                ? 'font-semibold text-ink dark:text-[#f0f2ed]'
                                : completed
                                  ? 'font-medium text-ink-soft dark:text-[#c9cdc4]'
                                  : 'text-muted dark:text-[#9aa0a6]'
                            }`}
                          >
                            {stepLabel(step)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile: vertical progress line */}
                <ol className="mt-7 sm:hidden">
                  {TIMELINE_STEPS.map((step, idx) => {
                    const completed = activeStepIndex >= idx;
                    const current = activeStepIndex === idx;
                    const StepIcon = stepIcon(step);
                    const railDone = activeStepIndex > idx;
                    return (
                      <li key={step} className="relative flex gap-3 pb-5 last:pb-0">
                        {idx < TIMELINE_STEPS.length - 1 && (
                          <span
                            className={`absolute left-[15px] top-8 h-[calc(100%-32px)] w-px ${railDone ? 'bg-royal' : 'bg-line dark:bg-[#2e3237]'}`}
                          />
                        )}
                        <span
                          className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                            current
                              ? 'bg-royal text-white ring-4 ring-royal/15'
                              : completed
                                ? 'bg-royal text-white'
                                : 'border border-line bg-stone text-muted dark:border-[#2e3237] dark:bg-[#26292e] dark:text-[#9aa0a6]'
                          }`}
                        >
                          {completed && !current ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            <StepIcon className="h-4 w-4" />
                          )}
                        </span>
                        <span
                          className={`pt-1.5 text-sm ${
                            current
                              ? 'font-semibold text-ink dark:text-[#f0f2ed]'
                              : completed
                                ? 'font-medium text-ink-soft dark:text-[#c9cdc4]'
                                : 'text-muted dark:text-[#9aa0a6]'
                          }`}
                        >
                          {stepLabel(step)}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
          </section>

          {/* Cancelled banner */}
          {trackedOrder.orderStatus === 'CANCELLED' && (
            <section className="rounded-2xl border border-rose-300 bg-rose-50 p-5 text-xs dark:border-rose-800 dark:bg-rose-950">
              <div className="flex items-start gap-2.5">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div className="space-y-1.5">
                  <p className="font-semibold text-rose-800 dark:text-rose-200">
                    {t.track_cancelledSummaryTitle}
                  </p>
                  {trackedOrder.cancellationReason && (
                    <p className="text-ink dark:text-[#f0f2ed]">
                      <span className="text-muted dark:text-[#9aa0a6]">
                        {t.track_cancellationReasonLabel}:{' '}
                      </span>
                      {trackedOrder.cancellationReason}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-muted dark:text-[#9aa0a6]">
                    {trackedOrder.cancellationSource && (
                      <span>
                        {t.track_cancellationSourceLabel}:{' '}
                        <strong className="text-ink dark:text-[#f0f2ed]">
                          {trackedOrder.cancellationSource === 'CUSTOMER'
                            ? t.track_sourceCustomer
                            : t.track_sourceStaff}
                        </strong>
                      </span>
                    )}
                    {trackedOrder.cancelledAt && (
                      <span>
                        {t.track_cancelledAtLabel}:{' '}
                        <strong className="font-mono text-ink dark:text-[#f0f2ed]">
                          {formatTrackDate(trackedOrder.cancelledAt, lang)}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Cancel — eligibility / blocked states */}
          {trackedOrder.canCancel ? (
            <section className={cardCls}>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <h3 className="text-sm font-semibold text-pine dark:text-[#f0f2ed]">
                  {t.track_cancelCardTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setCancelError('');
                    setCancelModalOpen(true);
                  }}
                  className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-rose-300 bg-rose-50 px-5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300 dark:hover:bg-rose-900"
                >
                  <XCircle className="h-4 w-4" />
                  <span>{t.track_cancelOrderBtn}</span>
                </button>
              </div>
            </section>
          ) : trackedOrder.cancellationBlockedReason === 'SHIPPED' ? (
            <section className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 text-xs dark:border-indigo-800 dark:bg-indigo-950/60">
              <div className="flex items-start gap-3">
                <Truck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700 dark:text-indigo-300" />
                <div>
                  <h3 className="font-semibold text-ink dark:text-[#f0f2ed]">
                    {t.track_shippedBlockedTitle}
                  </h3>
                  <p className="mt-1 leading-relaxed text-ink-soft dark:text-[#c9cdc4]">
                    {t.track_shippedBlockedDesc}
                  </p>
                </div>
              </div>
            </section>
          ) : trackedOrder.cancellationBlockedReason === 'DELIVERED' ? (
            <section className={cardCls}>
              <div className="flex items-start gap-3 text-xs">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-royal dark:text-[#0c96fe]" />
                <div>
                  <h3 className="font-semibold text-ink dark:text-[#f0f2ed]">
                    {t.track_deliveredBlockedTitle}
                  </h3>
                  <p className="mt-1 leading-relaxed text-muted dark:text-[#9aa0a6]">
                    {t.track_deliveredBlockedDesc}
                  </p>
                  <a
                    href="#/policy/returns"
                    className="mt-2 inline-flex items-center text-[11px] font-semibold text-royal underline-offset-4 hover:underline dark:text-[#0c96fe]"
                  >
                    {t.track_returnPolicyLink}
                  </a>
                </div>
              </div>
            </section>
          ) : trackedOrder.cancellationBlockedReason === 'RETURNED' ? (
            <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-xs dark:border-amber-800 dark:bg-amber-950">
              <div className="flex items-start gap-3">
                <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
                <div>
                  <h3 className="font-semibold text-ink dark:text-[#f0f2ed]">
                    {t.track_returnedBlockedTitle}
                  </h3>
                  <p className="mt-1 leading-relaxed text-ink-soft dark:text-[#c9cdc4]">
                    {t.track_returnedBlockedDesc}
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          {/* Items + totals */}
          <section className={cardCls}>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-royal dark:text-[#0c96fe]">
              {t.track_itemsHeading}
            </h3>
            <div className="mt-4 divide-y divide-line dark:divide-[#2e3237]">
              {trackedOrder.items.map((item) => (
                <div key={item.id} className="flex items-center gap-3 py-3 first:pt-0">
                  <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-stone dark:border-[#2e3237] dark:bg-[#26292e]">
                    {item.productImage && /^https?:\/\//.test(item.productImage) ? (
                      <img
                        src={sizedImage(item.productImage, 600)}
                        alt={item.productName}
                        className="h-full w-full object-contain"
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <Package className="h-5 w-5 text-muted dark:text-[#9aa0a6]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <a
                      href={`#/product/${encodeURIComponent(item.productSlug)}`}
                      className="block truncate text-xs font-medium text-ink hover:text-royal dark:text-[#f0f2ed] dark:hover:text-[#0c96fe]"
                    >
                      {item.productName}
                    </a>
                    <p className="mt-0.5 text-[11px] text-muted dark:text-[#9aa0a6]">
                      {item.colorName} · {t.track_sizeLabel} {item.size} · {t.track_qtyLabel}{' '}
                      {item.quantity}
                    </p>
                  </div>
                  <p className="taka text-xs font-medium text-ink dark:text-[#f0f2ed]">
                    {formatTaka(item.lineTotal)}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2 border-t border-line pt-4 text-xs dark:border-[#2e3237]">
              <div className="flex justify-between text-muted dark:text-[#9aa0a6]">
                <span>{t.track_subtotalLabel}</span>
                <span className="taka text-ink dark:text-[#f0f2ed]">
                  {formatTaka(trackedOrder.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-muted dark:text-[#9aa0a6]">
                <span>
                  {t.track_deliveryChargeLabel} ({localizedDistrict})
                </span>
                <span className="taka text-ink dark:text-[#f0f2ed]">
                  {formatTaka(trackedOrder.deliveryCharge)}
                </span>
              </div>
              <div className="flex justify-between border-t border-line pt-2.5 text-sm font-semibold text-ink dark:border-[#2e3237] dark:text-[#f0f2ed]">
                <span>{t.track_totalLabel}</span>
                <span className="taka text-royal dark:text-[#0c96fe]">
                  {formatTaka(trackedOrder.totalAmount)}
                </span>
              </div>
            </div>
          </section>

          {/* Delivery + activity */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className={`${cardCls} text-xs`}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-royal dark:text-[#0c96fe]">
                {t.track_deliveryHeading}
              </h3>
              <dl className="mt-4 space-y-3">
                <div>
                  <dt className="text-muted dark:text-[#9aa0a6]">{t.track_customerNameLabel}</dt>
                  <dd className="mt-0.5 font-medium text-ink dark:text-[#f0f2ed]">
                    {trackedOrder.customerName}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted dark:text-[#9aa0a6]">{t.track_mobileLabel}</dt>
                  <dd className="mt-0.5 font-mono text-ink dark:text-[#f0f2ed]">
                    {trackedOrder.maskedPhone}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted dark:text-[#9aa0a6]">{t.track_districtLabel}</dt>
                  <dd className="mt-0.5 text-ink dark:text-[#f0f2ed]">{localizedDistrict}</dd>
                </div>
                <div>
                  <dt className="text-muted dark:text-[#9aa0a6]">{t.track_addressLabel}</dt>
                  <dd className="mt-0.5 leading-relaxed text-ink-soft dark:text-[#c9cdc4]">
                    {trackedOrder.deliveryAddress}
                  </dd>
                </div>
                {trackedOrder.orderNotes && (
                  <div>
                    <dt className="text-muted dark:text-[#9aa0a6]">{t.track_orderNotesLabel}</dt>
                    <dd className="mt-0.5 text-ink-soft dark:text-[#c9cdc4]">
                      {trackedOrder.orderNotes}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            <section className={`${cardCls} text-xs`}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-royal dark:text-[#0c96fe]">
                {t.track_activityHeading}
              </h3>
              <div className="mt-4 space-y-4">
                {trackedOrder.timeline.map((ev) => {
                  const actionTitle =
                    t[`track_event_${ev.action}`] || ev.action.replace(/_/g, ' ');
                  const prevLabel = ev.previousStatus ? statusLabel(ev.previousStatus) : null;
                  const newLabel = ev.newStatus ? statusLabel(ev.newStatus) : null;
                  return (
                    <div key={ev.id} className="flex gap-3">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-royal/60 dark:bg-[#0c96fe]/60" />
                      <div className="min-w-0">
                        <p className="font-medium text-ink dark:text-[#f0f2ed]">{actionTitle}</p>
                        {prevLabel && newLabel ? (
                          <p className="mt-0.5 text-[11px] font-medium text-royal dark:text-[#0c96fe]">
                            {prevLabel} → {newLabel}
                          </p>
                        ) : newLabel ? (
                          <p className="mt-0.5 text-[11px] font-medium text-royal dark:text-[#0c96fe]">
                            {newLabel}
                          </p>
                        ) : null}
                        {ev.note && (
                          <p className="mt-0.5 text-[11px] text-ink-soft dark:text-[#c9cdc4]">{ev.note}</p>
                        )}
                        <p className="mt-1 font-mono text-[10px] text-muted dark:text-[#9aa0a6]">
                          {formatTrackDate(ev.createdAt, lang)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Cancel confirmation dialog */}
      {cancelModalOpen && trackedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 text-xs shadow-2xl dark:border-[#2e3237] dark:bg-[#1d1f24]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-pine dark:text-[#f0f2ed]">
                  {t.track_dialogTitle}
                </h2>
                <p className="mt-1 font-mono text-[11px] font-semibold text-royal dark:text-[#0c96fe]">
                  {trackedOrder.orderCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                aria-label={t.track_keepOrderBtn}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-line text-muted hover:text-ink dark:border-[#2e3237] dark:text-[#9aa0a6] dark:hover:text-[#f0f2ed]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 leading-relaxed text-muted dark:text-[#9aa0a6]">
              {t.track_dialogBody}
            </p>

            <form onSubmit={handleConfirmCustomerCancel} className="mt-4 space-y-3">
              <div>
                <label className="mb-1.5 block font-medium text-ink-soft dark:text-[#c9cdc4]">
                  {t.track_reasonSelectLabel}
                </label>
                <select
                  value={String(selectedPresetIdx)}
                  onChange={(e) => setSelectedPresetIdx(Number(e.target.value))}
                  className={`${inputCls} h-11`}
                >
                  {presetReasons.map((reasonOption, idx) => (
                    <option key={idx} value={idx}>
                      {reasonOption}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block font-medium text-ink-soft dark:text-[#c9cdc4]">
                  {t.track_customReasonLabel}
                </label>
                <textarea
                  rows={3}
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder={t.track_customReasonPlaceholder}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-royal focus:outline-none dark:border-[#2e3237] dark:bg-[#1d1f24] dark:text-[#f0f2ed] dark:focus:border-[#0c96fe]"
                />
              </div>

              {cancelError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
                  {cancelError}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => setCancelModalOpen(false)}
                  className="h-11 cursor-pointer rounded-full border border-line bg-white px-4 font-medium text-ink-soft hover:border-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:text-[#c9cdc4] dark:hover:border-[#0c96fe]"
                >
                  {t.track_keepOrderBtn}
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="h-11 cursor-pointer rounded-full bg-rose-600 px-4 font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {cancelling ? t.track_cancellingBtn : t.track_confirmCancelBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
