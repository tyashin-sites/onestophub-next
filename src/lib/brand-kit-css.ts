/**
 * Pure brand-kit helpers (no imports): parse the platform's brand-kit.json and
 * turn the customer's colours into CSS that overrides this site's palette.
 *
 * Rule (tyashin-platform CLAUDE.md §15h): the brand kit comes FIRST, the site's
 * own design is the fallback. Only `colorsSet` is read (colours the customer
 * chose); a colour equal to the one this site was designed with emits nothing.
 */
export interface BrandKitLogo {
  light?: string;
  dark?: string;
}

export type BrandColorKey =
  | 'primary'
  | 'primaryContrast'
  | 'accent'
  | 'background'
  | 'surface'
  | 'text'
  | 'textMuted'
  | 'border';

export interface BrandKit {
  logo: BrandKitLogo;
  colors: Partial<Record<BrandColorKey, string>>;
}

/** `--token` takes a CSS colour; `--token|hsl` / `--token|oklch` take a raw triple. */
export type Token = `--${string}`;

export interface SitePalette {
  /** The brand-kit colours this site was designed with: nothing to override while they match. */
  designed: Partial<Record<BrandColorKey, string>>;
  tokens: Partial<Record<BrandColorKey, Token[]>>;
  /** Darker shade of primary (hovers) and its pale tint. */
  primaryDeep?: Token[];
  primarySoft?: Token[];
  /** Set when the site has a dark scheme: which colour is the primary on dark ground. */
  dark?: { primaryFrom: 'primary' | 'accent' };
}

const SAFE_COLOR =
  /^(#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix)\([0-9a-z.,%/+\-\s#()]*\)|[a-z]{3,20})$/i;

const COLOR_KEYS: BrandColorKey[] = [
  'primary',
  'primaryContrast',
  'accent',
  'background',
  'surface',
  'text',
  'textMuted',
  'border',
];

function safeColor(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return s && s.length <= 60 && SAFE_COLOR.test(s) ? s : undefined;
}

function safeUrl(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : undefined;
}

const record = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;

export function parseBrandKit(data: unknown): BrandKit {
  const d = record(data);
  const logo = record(d.logo);
  const set = record(d.colorsSet);
  const colors: BrandKit['colors'] = {};
  for (const k of COLOR_KEYS) {
    const c = safeColor(set[k]);
    if (c) colors[k] = c;
  }
  return { logo: { light: safeUrl(logo.light), dark: safeUrl(logo.dark) }, colors };
}

type Rgb = [number, number, number];

function hexToRgb(v: string): Rgb | undefined {
  let h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v)?.[1];
  if (!h) return undefined;
  if (h.length === 3) h = h.replace(/./g, '$&$&');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
}

const round = (n: number, p: number) => String(Number(n.toFixed(p)));

function hslTriple(v: string): string | undefined {
  const rgb = hexToRgb(v);
  if (!rgb) return undefined;
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return `${round(h * 60, 1)} ${round(s * 100, 1)}% ${round(l * 100, 1)}%`;
}

function oklchTriple(v: string): string | undefined {
  const own = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/i.exec(v);
  if (own) return `${own[1]} ${own[2]} ${own[3]}`;
  const rgb = hexToRgb(v);
  if (!rgb) return undefined;
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const hue = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return `${round(L, 4)} ${round(Math.hypot(A, B), 4)} ${round(hue, 1)}`;
}

/** One declaration, or nothing when the colour cannot be written in the token's format. */
function declare(token: Token, color: string): string | undefined {
  const [name, format] = token.split('|');
  const value = format === 'hsl' ? hslTriple(color) : format === 'oklch' ? oklchTriple(color) : color;
  return value && `${name}:${value}`;
}

/** Mix a hex colour towards black (0) or white (1). Other syntaxes: no derived shade. */
function mixHex(color: string, keep: number, towards: 0 | 1): string | undefined {
  const rgb = hexToRgb(color);
  if (!rgb) return undefined;
  return `#${rgb
    .map((c) => Math.round((c * keep + towards * (1 - keep)) * 255).toString(16).padStart(2, '0'))
    .join('')}`;
}

const norm = (v: string) => v.toLowerCase().replace(/\s+/g, '');

/** CSS laying the customer's colours over the site palette; '' when there is nothing to change. */
export function brandKitCss(kit: BrandKit, site: SitePalette): string {
  const c = kit.colors;
  const changed = (k: BrandColorKey) => {
    const v = c[k];
    const own = site.designed[k];
    return v && (!own || norm(own) !== norm(v)) ? v : undefined;
  };
  const light: string[] = [];
  const add = (tokens: Token[] | undefined, color: string | undefined) => {
    if (!color) return;
    for (const t of tokens ?? []) {
      const css = declare(t, color);
      if (css) light.push(css);
    }
  };

  const primary = changed('primary');
  add(site.tokens.primary, primary);
  if (primary) {
    add(site.primaryDeep, mixHex(primary, 0.8, 0));
    add(site.primarySoft, mixHex(primary, 0.1, 1));
  }
  add(site.tokens.primaryContrast, changed('primaryContrast'));
  add(site.tokens.accent, changed('accent'));

  // Ground and text move only as a pair: one without the other can be unreadable.
  const pair = Boolean(c.background && c.text);
  if (pair) {
    for (const k of ['background', 'surface', 'text', 'textMuted', 'border'] as const) {
      add(site.tokens[k], changed(k));
    }
  }
  const ground = pair ? changed('background') : undefined;

  const rules = (selector: string, decls: string[]) =>
    decls.length ? `${selector}{${decls.join(';')}}` : '';
  // The layout paints the first frame with an inline background; follow the kit's.
  const paint = ground ? `html,body{background-color:${ground}!important}` : '';

  // `html:root` + one more pseudo-class (0,2,1) beats the site's own palette and
  // any plain `:root{}` block the platform injects, whatever the order.
  if (!site.dark) return rules('html:root:root', light) + paint;

  const dark: string[] = [];
  const accent = changed('accent');
  const onDark = site.dark.primaryFrom === 'accent' ? accent || primary : primary;
  if (onDark) {
    dark.push(`--brand-primary:color-mix(in oklab, ${onDark} 70%, #ffffff)`);
    dark.push(`--brand-primary-deep:color-mix(in oklab, ${onDark} 55%, #ffffff)`);
  }
  if (accent) {
    for (const t of site.tokens.accent ?? []) dark.push(`${t}:color-mix(in oklab, ${accent} 70%, #ffffff)`);
  }
  const lightCss = rules("html:root:not([data-theme='dark'])", light) + paint;
  const darkCss = rules("html:root:not([data-theme='light'])", dark);
  return (
    (lightCss && `@media (prefers-color-scheme: light){${lightCss}}`) +
    rules("html:root:is([data-theme='light'])", light) +
    (darkCss && `@media (prefers-color-scheme: dark){${darkCss}}`) +
    rules("html:root:is([data-theme='dark'])", dark)
  );
}
