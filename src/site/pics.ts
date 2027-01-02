// ─── Responsive pictures: a small copy for phones and small tiles, the full file for big screens ───
// Small copies: src/site/thumbs (frame portraits, 480px) and public/media/sm (banners, 960px).
const TH = import.meta.glob('./thumbs/*.webp', { eager: true, import: 'default' }) as Record<string, string>;
const THUMB: Record<string, string> = Object.fromEntries(Object.entries(TH).map(([k, v]) => [k.replace(/^.*\/|\.webp$/g, ''), v]));
const SMALL_MEDIA = new Set(['aegis-banner', 'chrono-banner', 'crux-banner', 'lobo-banner', 'salvage-banner', 'striker-banner', 'torch-eyes', 'torch-hero', 'torch-punch', 'zenith-banner', 'crux-breaker']);

export interface Pic { src: string; srcSet?: string; sizes?: string }

/** A frame's standing portrait (900px) with its 480px copy for tiles and icons. */
export function portrait(full: string, sizes = '(max-width: 640px) 45vw, 260px'): Pic {
  const m = /\/([a-z]+-stand)[^/]*\.webp(\?.*)?$/.exec(full);
  const t = m && THUMB[m[1]];
  return t ? { src: t, srcSet: `${t} 480w, ${full} 900w`, sizes } : { src: full };
}

/** A wide banner from /media with its 960px copy. */
export function banner(path: string, sizes = '100vw'): Pic {
  const m = /^\.\/media\/([^/]+)\.webp$/.exec(path);
  if (!m || !SMALL_MEDIA.has(m[1])) return { src: path };
  return { src: path, srcSet: `./media/sm/${m[1]}.webp 960w, ${path} 2400w`, sizes };
}

/** The 960px copy of a /media banner when there is one (for small tiles and phone backgrounds). */
export function smallBanner(path: string): string {
  const m = /^\.\/media\/([^/]+)\.webp$/.exec(path);
  return m && SMALL_MEDIA.has(m[1]) ? `./media/sm/${m[1]}.webp` : path;
}
