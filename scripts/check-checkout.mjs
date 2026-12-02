// Checkout redesign checks (মায়া, 2026-12-02).
// Run: npx tsx scripts/check-checkout.mjs
// 1) Delivery-fee / totals rules against the REAL deliveryFeeFor +
//    DEFAULT_SITE_SETTINGS (Dhaka ৳80 / outside ৳130 / free >= ৳1300).
// 2) New i18n keys exist in BOTH bn and en.
// 3) Checkout logic intact in CheckoutView.tsx (validation, resolve/
//    place flow, payment flags, demo handling, price drift, track-phone).
// 4) No WhatsApp anywhere in checkout. 5) Responsive design for
//    mobile / tablet / desktop (stacking, tap targets, collapsible
//    summary, sticky rail, no fixed widths that can overflow).
import { readFileSync, readdirSync } from 'node:fs';
import { deliveryFeeFor, DEFAULT_SITE_SETTINGS } from '../src/siteSettings.ts';

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ''}`); }
};

const view = readFileSync(new URL('../src/pages/CheckoutView.tsx', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../src/i18n.ts', import.meta.url), 'utf8');

// --- 1) Totals / fee rules (Settings defaults) ---
const S = DEFAULT_SITE_SETTINGS;
check('defaults are Dhaka 80 / outside 130 / free-min 1300',
  S.deliveryChargeInside === 80 && S.deliveryChargeOutside === 130 && S.freeDeliveryMin === 1300);
const fee = (sub, zone) => deliveryFeeFor(S, sub, zone);
check('subtotal 1250 inside → fee 80, total 1330', fee(1250, 'inside') === 80 && 1250 + fee(1250, 'inside') === 1330);
check('subtotal 1250 outside → fee 130, total 1380', fee(1250, 'outside') === 130 && 1250 + fee(1250, 'outside') === 1380);
check('subtotal 1300 inside → free (threshold inclusive)', fee(1300, 'inside') === 0);
check('subtotal 1299 inside → fee 80 (just below threshold)', fee(1299, 'inside') === 80);
check('subtotal 5000 outside → free', fee(5000, 'outside') === 0);
check('subtotal 0 → fee 0 (empty cart)', fee(0, 'inside') === 0 && fee(0, 'outside') === 0);
check('threshold 0 means free delivery OFF, not everything free',
  deliveryFeeFor({ ...S, freeDeliveryMin: 0 }, 5000, 'inside') === 80);

// --- 2) i18n parity: every new key in bn AND en ---
const newKeys = ['coContact', 'coShipping', 'coPayment', 'secureCheckout', 'payCODBadge',
  'payBkashSub', 'payNagadSub', 'paySafety', 'copyNumber', 'copiedLabel',
  'deliveryPromise', 'trustLine'];
const bnBlock = i18n.slice(i18n.indexOf('bn: {'), i18n.indexOf('en: {'));
const enBlock = i18n.slice(i18n.indexOf('en: {'));
for (const k of newKeys) {
  check(`i18n key ${k} in bn`, new RegExp(`^\\s*${k}:`, 'm').test(bnBlock));
  check(`i18n key ${k} in en`, new RegExp(`^\\s*${k}:`, 'm').test(enBlock));
}
// Every t.<key> used by the view must exist in both locales. The regex
// also catches DOM/JS properties after a word ending in "t"
// (document.getElementById, React.FormEvent, e.target.value …) —
// those are not i18n keys, so exclude them.
const JS_PROPS = new Set(['getElementById', 'FormEvent', 'value', 'length', 'trim', 'find', 'map', 'filter', 'includes', 'toLowerCase', 'replace', 'test', 'scrollIntoView', 'focus', 'setTimeout', 'push', 'slice', 'join', 'split', 'toString', 'charAt', 'indexOf']);
const used = [...new Set([...view.matchAll(/t\.([A-Za-z0-9_]+)/g)].map((m) => m[1]))].filter((k) => !JS_PROPS.has(k));
const missing = used.filter((k) => !new RegExp(`^\\s*${k}:`, 'm').test(bnBlock) || !new RegExp(`^\\s*${k}:`, 'm').test(enBlock));
check(`all ${used.length} t.* keys used by CheckoutView exist in bn+en`, missing.length === 0, missing.join(','));

// --- 3) Logic intact ---
const mustContain = [
  ['resolveCartItems(cart, site.developerMode)', 'resolve with developerMode flag'],
  ['placeOrder({', 'placeOrder call'],
  ['customerName: name.trim()', 'name passed trimmed'],
  ['deliveryZone: delivery', 'delivery zone rides along'],
  ['/^(?:880)?01[3-9]\\d{8}$/', 'BD mobile regex'],
  ['/^[A-Za-z0-9]{10}$/', 'TrxID 10-char rule'],
  ['failField(', 'field-error helper'],
  ['showPayment(m.key)', 'payment enable flags'],
  ['payNumberFor(payment)', 'real-number-only pay number'],
  ['priceAck', 'price-drift ack flow'],
  ["sessionStorage.setItem('neyli-track-phone'", 'track-order phone stash'],
  ['PENDING_VERIFICATION', 'bKash/Nagad verification note'],
  ['submittedTotal !== placed.totalAmount', 'server-reprice note'],
  ['missingUnreachable', 'missing grouped: unreachable'],
  ['missingOption', 'missing grouped: option'],
  ['missingGone', 'missing grouped: gone/demo'],
  ['aria-pressed', 'payment/zone buttons expose pressed state'],
];
for (const [s, label] of mustContain) check(`logic intact: ${label}`, view.includes(s));
check('no field reset on language change (no setName("") etc. outside init)',
  !/set(Name|Phone|Address|District|SenderNumber|TransactionId|Notes)\(''\)/.test(view.replace(/useState\(''\)/g, '')));
check('no useEffect depends on lang', !/useEffect\([^]*?\[\s*[^\]]*lang[^\]]*\]/.test(view));

// --- 4) No WhatsApp anywhere in checkout ---
check('no WhatsApp in CheckoutView', !/whatsapp/i.test(view));
// Scope to the checkout block of i18n (checkoutTitle … Footer marker):
// the footer WhatsApp contact link below it is the one allowed
// exception per Jaber's rule, so it must NOT count here.
const coStart = i18n.indexOf('checkoutTitle');
const coEnd = i18n.indexOf('// Footer', coStart);
const checkoutBlock = i18n.slice(coStart, coEnd === -1 ? undefined : coEnd);
check('checkout strings contain no WhatsApp', !/whatsapp/i.test(checkoutBlock));

// --- 5) New UI present ---
const uiMust = [
  ['t.coContact', 'section 1: contact'],
  ['t.coShipping', 'section 2: shipping'],
  ['t.coPayment', 'section 3: payment'],
  ['t.payCODBadge', 'COD popular badge'],
  ['t.payBkashSub', 'bKash explainer'],
  ['t.payNagadSub', 'Nagad explainer'],
  ['t.paySafety', 'PIN/OTP safety line'],
  ['copyPayNumber', 'copy-number button'],
  ['t.deliveryPromise', 'delivery promise box'],
  ['t.trustLine', 'trust line under button'],
  ['t.secureCheckout', 'secure-checkout lock chip'],
  ['formatTaka(displayTotal)', 'confirm button shows the total'],
  ['summaryOpen', 'mobile collapsible summary state'],
];
for (const [s, label] of uiMust) check(`new UI: ${label}`, view.includes(s));

// --- 6) Responsive: mobile / tablet / desktop ---
check('form + summary stack on mobile, 2-col rail on desktop (lg:grid-cols)',
  view.includes('lg:grid-cols-[1fr_380px]'));
check('name+phone side-by-side from sm, stacked below (sm:grid-cols-2)',
  view.includes('sm:grid-cols-2'));
check('summary first on mobile, rail on desktop (order-first / lg:order-none)',
  view.includes('order-first') && view.includes('lg:order-none'));
check('summary collapsible on mobile only (chevron hidden on lg)',
  view.includes('lg:hidden') && view.includes('ChevronDown'));
check('summary sticky rail on desktop (lg:sticky)',
  view.includes('lg:sticky lg:top-24'));
check('payment rows + confirm button are thumb-sized (min-h-14)',
  (view.match(/min-h-14/g) || []).length >= 2);
check('inputs are thumb-sized (min-h-12)', view.includes('min-h-12'));
check('no fixed pixel widths that can overflow small screens',
  !/w-\[\d+px\]/.test(view));
check('flex children can shrink (min-w-0) so long names cannot overflow',
  (view.match(/min-w-0/g) || []).length >= 2);
check('section padding grows with screen (p-5 sm:p-6)', view.includes('p-5') && view.includes('sm:p-6'));
check('title scales up on larger screens (text-3xl sm:text-4xl)',
  view.includes('text-3xl') && view.includes('sm:text-4xl'));
check('images stay whole, never cropped (object-contain)',
  view.includes('object-contain'));
check('no horizontal-scroll risk: grid uses minmax-safe 1fr column',
  view.includes('[1fr_380px]'));

// --- 7) Built JS contains the new strings (they live in the i18n
// STRINGS object, bundled into the main chunk — not the lazy
// CheckoutView chunk — so search every built asset).
const distDir = new URL('../dist/assets/', import.meta.url);
const chunk = readdirSync(distDir).find((f) => f.startsWith('CheckoutView-') && f.endsWith('.js'));
const distFiles = readdirSync(distDir).filter((f) => f.endsWith('.js'));
const builtAll = distFiles.map((f) => readFileSync(new URL(`../dist/assets/${f}`, import.meta.url), 'utf8')).join('\n');
check('built CheckoutView chunk exists', Boolean(chunk));
for (const s of ['জনপ্রিয়', 'নিরাপদ চেকআউট', 'PIN বা OTP', '২–৩ দিনের মধ্যে ডেলিভারি']) {
  check(`built JS contains "${s}"`, builtAll.includes(s));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
