// Policy pages — customer pages on the SHOP (Vercel), not Render.
// Ported from the admin storefront (admin-settings-work/src/pages/
// PolicyPage.tsx). Footer links used to point at Render's
// /policy/<slug>, which 302s to /secure-admin (Render is admin-only),
// so every footer link landed on staff sign-in. These pages live on
// the shop origin now (#/policy/shipping, #/policy/returns,
// #/policy/privacy, #/policy/contact).
//
// Content comes from the same wording as the admin page, with live
// values from admin Settings (delivery charges, contact details) via
// the shop's useSiteSettings — placeholders are already sanitised
// away there, so no placeholder contact can leak here. An unknown
// slug shows a not-found state instead of silently showing another
// policy (audit P2 note on the admin fallback).

import type { Lang } from '../i18n';
import type { SiteSettings } from '../siteSettings';
import { formatTaka } from '../data/products';

const KNOWN_SLUGS = ['shipping', 'returns', 'privacy', 'contact'] as const;

export function PolicyPage({
  slug,
  t,
  lang,
  site,
}: {
  slug: string;
  t: Record<string, string>;
  lang: Lang;
  site: SiteSettings;
}) {
  const isKnown = (KNOWN_SLUGS as readonly string[]).includes(slug);

  if (!isKnown) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center sm:px-6">
        <p className="text-lg font-semibold text-pine dark:text-[#f0f2ed]">{t.notFound}</p>
        <p className="mt-2 text-muted dark:text-[#9aa0a6]">{t.notFoundSub}</p>
        <a
          href="#/shop"
          className="mt-6 inline-flex min-h-12 items-center rounded-full bg-royal px-6 font-semibold text-white"
        >
          {t.backToShop}
        </a>
      </div>
    );
  }

  const sections: Record<string, { title: string; paragraphs: string[] }> = {
    shipping: {
      title: t.policy_shippingTitle,
      paragraphs: [
        lang === 'bn'
          ? `${site.storeName}-${t.policy_shippingP1Suffix}`
          : `Orders placed on ${site.storeName} ${t.policy_shippingP1Suffix}`,
        `${t.policy_shippingP2Prefix} ${formatTaka(site.deliveryChargeInside)} ${t.policy_shippingP2Mid} ${formatTaka(site.deliveryChargeOutside)}${t.policy_shippingP2Suffix}`,
        // Free delivery over the threshold — shown only when the
        // threshold is actually on (min > 0; 0 = off on the server).
        ...(site.freeDeliveryMin > 0
          ? [
              `${t.policy_shippingFreePrefix} ${formatTaka(site.freeDeliveryMin)} ${t.policy_shippingFreeSuffix}`,
            ]
          : []),
        t.policy_shippingP3,
      ],
    },
    returns: {
      title: t.policy_returnsTitle,
      paragraphs: [t.policy_returnsP1, t.policy_returnsP2],
    },
    privacy: {
      title: t.policy_privacyTitle,
      paragraphs: [
        t.policy_privacyP1,
        t.policy_privacyP2,
        t.policy_privacyP3,
        t.policy_privacyP4,
      ],
    },
    contact: {
      title: t.policy_contactTitle,
      paragraphs: [
        `${t.policy_contactEmailPrefix} ${site.contactEmail}`,
        `${t.policy_contactPhonePrefix} ${site.contactPhone}`,
        t.policy_contactNote,
      ],
    },
  };

  const active = sections[slug];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-semibold text-pine dark:text-[#f0f2ed]">
        {active.title}
      </h1>
      <div className="mt-6 space-y-4 border-t border-line pt-6 text-sm leading-relaxed text-ink-soft dark:border-[#2e3237] dark:text-[#c9cdc4]">
        {active.paragraphs.map((p, idx) => (
          <p key={idx}>{p}</p>
        ))}
      </div>

      {slug === 'contact' && (
        <div className="mt-6 space-y-2 rounded-2xl border border-line bg-white p-5 text-sm dark:border-[#2e3237] dark:bg-[#1d1f24]">
          <a
            href={`tel:${site.contactPhone.replace(/\s+/g, '')}`}
            className="block font-medium text-royal hover:underline dark:text-[#0c96fe]"
          >
            {site.contactPhone}
          </a>
          <a
            href={`mailto:${site.contactEmail}`}
            className="block font-medium text-royal hover:underline dark:text-[#0c96fe]"
          >
            {site.contactEmail}
          </a>
          <p className="text-xs text-muted dark:text-[#9aa0a6]">{site.shopAddress}</p>
        </div>
      )}

      <a
        href="#/shop"
        className="mt-8 inline-flex min-h-11 items-center rounded-full border border-line bg-white px-5 text-sm font-medium text-royal transition-colors hover:border-royal dark:border-[#2e3237] dark:bg-[#1d1f24] dark:text-[#0c96fe] dark:hover:border-[#0c96fe]"
      >
        {t.backToShop}
      </a>
    </div>
  );
}
