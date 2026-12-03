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
  /** True when the line is a demo product, set at add time from
      p.demo. Checkout refuses demo lines while Developer Mode is OFF
      (checkoutApi.ts) — so a cart kept from a dev-ON visit can never
      order a demo once the mode flips OFF. */
  demo?: boolean;
  /** True when the line's product is a free-delivery product, set at add
      time from p.freeDelivery (Jaber, 2026-12-02): an order of only
      free-delivery lines ships free even below the threshold. Old saved
      carts lack it — they are treated as not free (fail safe). */
  freeDelivery?: boolean;
}

// Per-line quantity cap (P3-7): the static catalogue carries no live
// stock, so a sane per-order maximum keeps unfulfillable orders out of
// the admin. The server still enforces real stock at order time.
export const MAX_QTY_PER_LINE = 10;
