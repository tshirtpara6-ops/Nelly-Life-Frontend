// Cart types + per-line cap — moved out of App.tsx (2026-11-30,
// performance pass) so lazy-loaded pages can use them without
// importing the whole app bundle. Logic unchanged.

export interface CartItem {
  slug: string;
  name: string;
  nameBn: string;
  color: string;
  colorBn: string;
  size: string;
  price: number;
  image: string;
  qty: number;
}

// Per-line quantity cap (P3-7): the static catalogue carries no live
// stock, so a sane per-order maximum keeps unfulfillable orders out of
// the admin. The server still enforces real stock at order time.
export const MAX_QTY_PER_LINE = 10;
