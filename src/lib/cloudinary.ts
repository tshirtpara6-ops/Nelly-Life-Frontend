// Right-sized Cloudinary URLs (performance, 2026-11-30): admin product
// photos live on Cloudinary and the raw URLs are full-size originals.
// Requesting a sized variant (w_600 for thumbnails, w_1000 for the
// gallery) costs nothing extra on the free tier and makes the shop far
// lighter on slow mobile connections. Non-Cloudinary URLs (bundled
// local photos, logos, hero) pass through untouched, and a URL that
// already carries a transform is never double-transformed.
export function sizedImage(url: string, width: 600 | 1000): string {
  if (!url || !url.includes('res.cloudinary.com')) return url;
  const marker = '/upload/';
  const idx = url.indexOf(marker);
  if (idx === -1) return url;
  const after = url.slice(idx + marker.length);
  const first = after.split('/')[0];
  // No transform yet: the segment right after /upload/ is the version
  // (v1234567890). Anything else there is already a transform (or an
  // unusual URL) — leave it alone.
  if (!/^v\d+$/.test(first)) return url;
  return url.slice(0, idx + marker.length) + `w_${width},q_auto,f_auto/` + after;
}
