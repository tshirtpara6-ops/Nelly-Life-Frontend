// Shared per-combination availability (রূপ, 2026-12-02) — ONE place
// for every quick-add / buy path, so a sold-out variant can never enter
// the cart from any card. The admin sends per-colour sizes WITH stock;
// a size can be out for one colour and in for another (Hibbett/Nike
// pattern: "not available for this combination"). A size with NO stock
// entry has unknown stock and stays available, exactly as before.
// Moved here unchanged from ProductDetail.tsx so App.tsx (home/shop
// cards) and the product page share the exact same rules.
import type { Product, ProductColor } from '../data/products';

/** Stock units the admin sent for one colour+size, if any. */
export function stockFor(p: Product, colorName: string, s: string): number | undefined {
  return p.variantStock?.[colorName]?.[s];
}

export function sizeAvailableFor(p: Product, colorName: string, s: string): boolean {
  const vs = p.variantSizes?.[colorName];
  if (vs !== undefined && !vs.includes(s)) return false;
  const st = stockFor(p, colorName, s);
  return st === undefined || st > 0;
}

export function firstAvailableSize(p: Product, colorName: string): string {
  return p.sizes.find((s) => sizeAvailableFor(p, colorName, s)) ?? p.sizes[0];
}

/** Quick-add variant: the first colour that HAS a live size, and that
    colour's first live size. null when NO colour has any live size —
    the card's quick-add must then be disabled, never fall back to a
    dead size (the old `?? p.sizes[0]` fallback let a fully sold-out
    product into the cart). */
export function quickAddVariant(p: Product): { color: ProductColor; size: string } | null {
  for (const color of p.colors) {
    const size = p.sizes.find((s) => sizeAvailableFor(p, color.name, s));
    if (size !== undefined) return { color, size };
  }
  return null;
}

/** True when no colour has any live size — the whole product is out. */
export function isFullySoldOut(p: Product): boolean {
  return quickAddVariant(p) === null;
}
