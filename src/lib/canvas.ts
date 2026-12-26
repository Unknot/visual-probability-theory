export type RGB = [number, number, number];

export interface ThemeColors {
  dark: boolean;
  bg: RGB;
  fg: RGB;
  muted: RGB;
  subtle: RGB;
  surface: RGB;
  card: RGB;
  border: RGB;
  blue: RGB;
  amber: RGB;
  teal: RGB;
  crimson: RGB;
  purple: RGB;
  gold: RGB;
}

export function parseColor(str: string | null | undefined, fallback: RGB): RGB {
  if (!str) return fallback;
  const s = str.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return fallback;
}

export function rgba(rgb: RGB, alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

export function getThemeColors(): ThemeColors {
  const cs = getComputedStyle(document.documentElement);
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    dark,
    bg: parseColor(cs.getPropertyValue('--bg'), dark ? [18, 21, 28] : [250, 249, 245]),
    fg: parseColor(cs.getPropertyValue('--fg'), dark ? [232, 235, 240] : [28, 29, 33]),
    muted: parseColor(cs.getPropertyValue('--muted'), dark ? [166, 176, 192] : [88, 93, 104]),
    subtle: parseColor(cs.getPropertyValue('--subtle'), dark ? [127, 138, 156] : [118, 124, 137]),
    surface: parseColor(cs.getPropertyValue('--surface'), dark ? [25, 30, 40] : [242, 240, 232]),
    card: parseColor(cs.getPropertyValue('--card'), dark ? [29, 35, 47] : [255, 255, 255]),
    border: parseColor(cs.getPropertyValue('--border'), dark ? [44, 52, 68] : [221, 216, 204]),
    blue: parseColor(cs.getPropertyValue('--c-blue'), dark ? [78, 165, 224] : [31, 120, 180]),
    amber: parseColor(cs.getPropertyValue('--c-amber'), dark ? [240, 138, 56] : [217, 95, 2]),
    teal: parseColor(cs.getPropertyValue('--c-teal'), dark ? [52, 195, 154] : [27, 158, 119]),
    crimson: parseColor(cs.getPropertyValue('--c-crimson'), dark ? [232, 102, 87] : [192, 57, 43]),
    purple: parseColor(cs.getPropertyValue('--c-purple'), dark ? [161, 136, 220] : [106, 81, 163]),
    gold: parseColor(cs.getPropertyValue('--c-gold'), dark ? [229, 185, 58] : [194, 139, 0]),
  };
}

export interface FitCanvasResult {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
}

export function fitCanvas(canvas: HTMLCanvasElement, cssH: number): FitCanvasResult {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(260, Math.floor(rect.width));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h: cssH };
}

export function observeResize(elements: Element[], onResize: () => void): () => void {
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => onResize());
    for (const el of elements) ro.observe(el);
    return () => ro.disconnect();
  }
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}
