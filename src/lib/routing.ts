// Hash routing helpers — moved out of App.tsx (2026-11-30,
// performance pass) so lazy-loaded pages can navigate without
// importing the whole app bundle. Logic unchanged.

export type Route =
  | { view: 'home' }
  | { view: 'shop'; category?: string; audience?: string; group?: string }
  | { view: 'product'; slug: string }
  | { view: 'checkout' }
  | { view: 'track-order'; code?: string }
  | { view: 'policy'; slug: string };

// Gateway mega-menu links (fixed/src/App.tsx) — matched exactly:
//   category: `${VERCEL_URL}#/shop/category/${encodeURIComponent(p.category)}`
//   audience: `${VERCEL_URL}#/shop/audience/${aud}`  (aud = men/women/teens/kids)
// decodeURIComponent reverses the category encoding here.
// Track order also accepts a code: #/track-order?code=NL-1001 — the
// order-confirmation screen links straight into it, pre-filled.
export function parseHash(): Route {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  if (parts[0] === 'shop') {
    if (parts[1] === 'category' && parts[2]) {
      try {
        return { view: 'shop', category: decodeURIComponent(parts[2]) };
      } catch {
        return { view: 'shop', category: parts[2] };
      }
    }
    if (parts[1] === 'audience' && parts[2]) {
      return { view: 'shop', audience: parts[2] };
    }
    // Group route (P1-3): #/shop/group/<groupKey> shows a whole home
    // section — 'new', 'featured', or a product group (topwear /
    // bottomwear / traditional). The section's View More links here so
    // every section product is reachable, not just its first category.
    if (parts[1] === 'group' && parts[2]) {
      return { view: 'shop', group: parts[2] };
    }
    return { view: 'shop' };
  }
  if (parts[0] === 'product' && parts[1]) return { view: 'product', slug: parts[1] };
  if (parts[0] === 'checkout') return { view: 'checkout' };
  if (parts[0] === 'track-order') {
    const code = new URLSearchParams(queryPart || '').get('code') || '';
    return { view: 'track-order', code: code || undefined };
  }
  if (parts[0] === 'policy' && parts[1]) return { view: 'policy', slug: parts[1] };
  return { view: 'home' };
}

export function go(path: string) {
  window.location.hash = '#/' + path;
  window.scrollTo({ top: 0 });
}
