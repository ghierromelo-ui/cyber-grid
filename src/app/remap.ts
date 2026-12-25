// ─── Palette remap: a per-pixel colour shader for Rig art ─────────────────────
// A palette is a list of HSL rules (assets/cosmetics/palettes/*.json): the
// first rule whose hue/saturation/lightness ranges match a pixel recolours it;
// unmatched pixels (skin, line art) are kept. This swaps whole colour families
// (navy armour → matte black, cyan energy → crimson) without duplicate sprites.
// In the browser the result is drawn once per image to a canvas and cached.
import { useEffect, useState } from 'react';

export interface PaletteRule {
  name?: string;
  /** Degrees, saturation and lightness ranges (inclusive). Omitted = any. */
  hue?: [number, number]; sat?: [number, number]; light?: [number, number];
  /** New hue (degrees) and saturation; omitted keeps the pixel's own. */
  set: { h?: number; s?: number };
  /** Map lightness [from0, from1] → [to0, to1] (clamped). Omitted keeps it. */
  light_map?: [number, number, number, number];
}
export interface Palette { id: string; name: string; note?: string; rules: PaletteRule[] }

const files = import.meta.glob<Palette>('./assets/cosmetics/palettes/*.json', { eager: true, import: 'default' });
export const PALETTES: Record<string, Palette> = Object.fromEntries(Object.values(files).map((p) => [p.id, p]));

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
const inside = (v: number, r?: [number, number]) => !r || (v >= r[0] && v <= r[1]);

/** Recolour one pixel. Returns the input when no rule matches. */
export function remapPixel(r: number, g: number, b: number, rules: PaletteRule[]): [number, number, number] {
  const [h, s, l] = rgbToHsl(r, g, b);
  for (const ru of rules) {
    if (!inside(h, ru.hue) || !inside(s, ru.sat) || !inside(l, ru.light)) continue;
    let nl = l;
    if (ru.light_map) {
      const [a0, a1, b0, b1] = ru.light_map;
      const t = Math.min(1, Math.max(0, (l - a0) / (a1 - a0)));
      nl = b0 + t * (b1 - b0);
    }
    return hslToRgb(ru.set.h ?? h, ru.set.s ?? s, nl);
  }
  return [r, g, b];
}
/** Recolour RGBA pixel data in place (transparent pixels are skipped). */
export function remapPixels(data: Uint8ClampedArray, rules: PaletteRule[]) {
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const [r, g, b] = remapPixel(data[i], data[i + 1], data[i + 2], rules);
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
  }
  return data;
}

const cache = new Map<string, Promise<string>>();
/** Remapped copy of an image as an object URL (cached per image and palette). */
export function remapImage(src: string, paletteId: string): Promise<string> {
  const pal = PALETTES[paletteId];
  if (!pal || typeof document === 'undefined') return Promise.resolve(src);
  const key = `${paletteId}|${src}`;
  let p = cache.get(key);
  if (!p) {
    p = new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (!ctx) return resolve(src);
          ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(0, 0, c.width, c.height);
          remapPixels(d.data, pal.rules);
          ctx.putImageData(d, 0, 0);
          c.toBlob((b) => resolve(b ? URL.createObjectURL(b) : src), 'image/webp', 0.9);
        } catch { resolve(src); }
      };
      img.onerror = () => resolve(src);
      img.src = src;
    });
    cache.set(key, p);
  }
  return p;
}
/** The image recoloured by `paletteId` (the original until the remap is ready). */
export function useRemapped(src: string, paletteId?: string): string {
  const [out, setOut] = useState<{ key: string; url: string } | null>(null);
  const key = paletteId ? `${paletteId}|${src}` : '';
  useEffect(() => {
    if (!paletteId) return;
    let live = true;
    void remapImage(src, paletteId).then((url) => live && setOut({ key, url }));
    return () => { live = false; };
  }, [src, paletteId, key]);
  return paletteId && out?.key === key ? out.url : src;
}
