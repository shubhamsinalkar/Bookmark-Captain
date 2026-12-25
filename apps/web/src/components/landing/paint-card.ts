/**
 * Draws a sample saved post (cover, logo, source, title) on a 2D canvas. The covers are painted in
 * code, so the landing page downloads no pictures.
 */
import { PLATFORM_LOGOS } from '@bc/shared/logos';
import type { Save } from './saves';

type Context = CanvasRenderingContext2D;
type Random = () => number;
type Painter = (c: Context, w: number, h: number, hue: number, random: Random) => void;

const PAPER = '#fbfafc';
const INK = '#17131c';
const INK_SOFT = '#6c6573';

const hsl = (h: number, s: number, l: number, a = 1) => `hsl(${h} ${s}% ${l}% / ${a})`;

/** The same "random" numbers on every visit, so each cover always looks the same. */
export function seededRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state % 10000) / 10000;
  };
}

function circle(c: Context, x: number, y: number, r: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

/** A wavy hill line, filled down to the bottom edge. */
function ridge(
  c: Context,
  w: number,
  h: number,
  base: number,
  height: number,
  random: Random,
  fill: string,
) {
  const a = random() * 6;
  const b = random() * 6;
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) {
    const u = (x / w) * 6;
    c.lineTo(x, base + Math.sin(u + a) * height + Math.sin(u * 2.3 + b) * height * 0.4);
  }
  c.lineTo(w, h);
  c.fill();
}

const ART = {
  hills(c, w, h, hue, random) {
    circle(c, w * 0.68, h * 0.38, h * 0.17, hsl(hue + 25, 95, 80));
    for (let i = 0; i < 4; i++) {
      const fill = hsl(hue - i * 12, 55, 46 - i * 10);
      ridge(c, w, h, h * (0.5 + i * 0.13), h * 0.07, random, fill);
    }
  },
  sea(c, w, h, hue, random) {
    circle(c, w * 0.32, h * 0.32, h * 0.11, hsl(48, 85, 86));
    for (let i = 0; i < 5; i++) {
      ridge(c, w, h, h * (0.56 + i * 0.1), h * 0.022, random, hsl(hue, 55, 38 - i * 6));
    }
    c.fillStyle = hsl(hue, 40, 12);
    c.fillRect(w * 0.76, h * 0.26, w * 0.045, h * 0.4);
    circle(c, w * 0.7825, h * 0.24, h * 0.045, hsl(45, 100, 74));
  },
  night(c, w, h, hue, random) {
    for (let i = 0; i < 22; i++) {
      const bw = w * (0.03 + random() * 0.06);
      const bh = h * (0.15 + random() * 0.42);
      const x = random() * w;
      c.fillStyle = hsl(hue + random() * 30, 45, 12 + random() * 10);
      c.fillRect(x, h * 0.78 - bh, bw, bh);
      for (let j = 0; j < 7; j++) {
        c.fillStyle = hsl(random() > 0.5 ? 42 : 325, 95, 70, 0.9);
        c.fillRect(x + random() * bw * 0.8, h * 0.78 - random() * bh, w * 0.008, h * 0.014);
      }
    }
    c.fillStyle = hsl(hue, 60, 8);
    c.fillRect(0, h * 0.78, w, h * 0.22);
    c.fillStyle = hsl(42, 95, 76);
    for (let i = 0; i < 9; i++) c.fillRect(w * (0.04 + i * 0.107), h * 0.83, w * 0.075, h * 0.06);
  },
  plate(c, w, h, hue) {
    circle(c, w * 0.5, h * 0.54, h * 0.4, '#f7efe4');
    circle(c, w * 0.5, h * 0.54, h * 0.31, '#e8dac6');
    circle(c, w * 0.5, h * 0.54, h * 0.26, hsl(hue, 82, 44));
    circle(c, w * 0.46, h * 0.49, h * 0.12, hsl(hue + 6, 88, 54));
    const leaves: [number, number, number][] = [
      [0.55, 0.52, 0.4],
      [0.47, 0.6, -0.7],
      [0.53, 0.42, 1.2],
    ];
    for (const [x, y, turn] of leaves) {
      c.fillStyle = hsl(118, 45, 32);
      c.beginPath();
      c.ellipse(w * x, h * y, h * 0.075, h * 0.035, turn, 0, Math.PI * 2);
      c.fill();
    }
  },
  plant(c, w, h, hue, random) {
    for (let i = 0; i < 34; i++) {
      const x = w * (0.12 + random() * 0.76);
      const y = h * (0.12 + random() * 0.6);
      c.fillStyle = hsl(hue - 25 + random() * 50, 48, 24 + random() * 34);
      c.beginPath();
      c.ellipse(x, y, h * 0.13, h * 0.05, random() * 3, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 7; i++) {
      const x = w * (0.15 + random() * 0.7);
      circle(c, x, h * (0.15 + random() * 0.5), h * 0.035, hsl(8, 90, 62));
    }
    c.fillStyle = hsl(16, 60, 45);
    c.fillRect(w * 0.12, h * 0.74, w * 0.76, h * 0.26);
  },
  cabin(c, w, h, hue, random) {
    ridge(c, w, h, h * 0.6, h * 0.1, random, hsl(160, 28, 26));
    ridge(c, w, h, h * 0.76, h * 0.04, random, hsl(150, 30, 16));
    c.fillStyle = hsl(hue, 48, 30);
    c.fillRect(w * 0.34, h * 0.48, w * 0.32, h * 0.34);
    c.fillStyle = hsl(hue, 40, 15);
    c.beginPath();
    c.moveTo(w * 0.28, h * 0.5);
    c.lineTo(w * 0.5, h * 0.22);
    c.lineTo(w * 0.72, h * 0.5);
    c.fill();
    c.fillStyle = hsl(44, 100, 70);
    c.fillRect(w * 0.4, h * 0.57, w * 0.07, h * 0.1);
    c.fillRect(w * 0.53, h * 0.57, w * 0.07, h * 0.1);
  },
  code(c, w, h, hue, random) {
    c.fillStyle = hsl(hue, 45, 11);
    c.fillRect(0, 0, w, h);
    const shifts = [0, 70, 150, 215];
    for (let i = 0; i < 8; i++) {
      let x = w * (0.08 + (i % 4 === 0 ? 0 : 0.06 + (i % 3) * 0.04));
      for (let j = 0; j < 4; j++) {
        const length = w * (0.05 + random() * 0.17);
        if (x + length > w * 0.94) break;
        c.fillStyle = hsl(hue + (shifts[Math.floor(random() * 4)] ?? 0), 75, 68);
        c.fillRect(x, h * (0.13 + i * 0.1), length, h * 0.042);
        x += length + w * 0.025;
      }
    }
  },
  type(c, w, h, hue) {
    c.fillStyle = hsl(hue + 180, 60, 16);
    c.font = `800 ${h * 1.12}px Georgia, serif`;
    c.fillText('Rg', w * 0.03, h * 0.86);
    circle(c, w * 0.88, h * 0.2, h * 0.09, hsl(5, 88, 58));
  },
  boxes(c, w, h, hue) {
    const box = (x: number, y: number, bw: number, bh: number, light: number) => {
      c.fillStyle = hsl(hue + light, 78, light);
      c.fillRect(w * x, h * y, w * bw, h * bh);
    };
    box(0.08, 0.14, 0.5, 0.72, 34);
    box(0.13, 0.22, 0.4, 0.26, 72);
    box(0.13, 0.54, 0.18, 0.24, 58);
    box(0.35, 0.54, 0.18, 0.24, 84);
    box(0.63, 0.14, 0.29, 0.32, 80);
    box(0.63, 0.54, 0.29, 0.32, 48);
  },
  arcs(c, w, h, hue) {
    for (let i = 7; i > 0; i--) {
      circle(c, w * 0.22, h, h * i * 0.17, hsl(hue + i * 22, 62, i % 2 ? 60 : 30));
    }
  },
  gears(c, w, h, hue) {
    const gear = (x: number, y: number, r: number, teeth: number, light: number) => {
      c.save();
      c.translate(w * x, h * y);
      c.fillStyle = hsl(hue, 52, light);
      for (let i = 0; i < teeth; i++) {
        c.rotate((Math.PI * 2) / teeth);
        c.fillRect(-r * 0.1, -r * 1.16, r * 0.2, r * 0.4);
      }
      circle(c, 0, 0, r, hsl(hue, 52, light));
      circle(c, 0, 0, r * 0.68, hsl(hue, 35, 14));
      circle(c, 0, 0, r * 0.34, hsl(hue, 62, light + 14));
      circle(c, 0, 0, r * 0.1, hsl(350, 80, 50));
      c.restore();
    };
    gear(0.33, 0.52, h * 0.34, 22, 48);
    gear(0.67, 0.34, h * 0.19, 14, 62);
    gear(0.73, 0.75, h * 0.23, 16, 38);
  },
  balls(c, w, h, hue) {
    for (let i = 0; i < 7; i++) {
      const angle = Math.PI * (0.06 + i * 0.147);
      const x = w * 0.5 - Math.cos(angle) * w * 0.35;
      const y = h * 0.86 - Math.sin(angle) * h * 0.64;
      circle(c, x, y, h * 0.09, hsl(hue + i * 48, 88, 62));
      circle(c, x - h * 0.025, y - h * 0.03, h * 0.025, 'rgb(255 255 255 / .7)');
    }
  },
  chart(c, w, h, hue) {
    [0.8, 0.72, 0.76, 0.58, 0.44, 0.38, 0.3].forEach((value, i) => {
      c.fillStyle = hsl(i > 3 ? 150 : hue, 65, i > 3 ? 58 : 34 + i * 4);
      c.fillRect(w * (0.09 + i * 0.12), h * (0.9 - value * 0.85), w * 0.09, h * value * 0.85);
    });
  },
} satisfies Record<string, Painter>;

export type Artwork = keyof typeof ART;

function paintCover(c: Context, save: Save, x: number, y: number, w: number, h: number) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.translate(x, y);
  const light = save.art === 'type' || save.art === 'boxes';
  const sky = c.createLinearGradient(0, 0, w * 0.3, h);
  sky.addColorStop(0, hsl(save.hue + 16, 62, light ? 78 : 26));
  sky.addColorStop(1, hsl(save.hue - 14, 72, light ? 64 : 58));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const painters: Record<Artwork, Painter> = ART;
  painters[save.art](c, w, h, save.hue, seededRandom((save.id + 3) * 7919 + 13));
  c.restore();
}

/** Canvas can't use the logo's CSS gradient, so Instagram's is rebuilt here. */
function instagramTile(c: Context, size: number): CanvasGradient {
  const [x, y] = [size * 0.3, size * 1.07];
  const gradient = c.createRadialGradient(x, y, 0, x, y, size * 1.3);
  gradient.addColorStop(0, '#fdf497');
  gradient.addColorStop(0.4, '#fd5949');
  gradient.addColorStop(0.6, '#d6249f');
  gradient.addColorStop(0.95, '#285aeb');
  return gradient;
}

function paintLogo(c: Context, platform: Save['platform'], x: number, y: number, size: number) {
  const logo = PLATFORM_LOGOS[platform];
  if (!logo) return;
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.roundRect(0, 0, size, size, size * 0.28);
  c.fillStyle = platform === 'instagram' ? instagramTile(c, size) : (logo.tile ?? '#fff');
  c.fill();
  const inset = (size * (1 - logo.scale)) / 2;
  c.translate(inset, inset);
  c.scale((size * logo.scale) / 24, (size * logo.scale) / 24);
  for (const shape of logo.shapes) {
    c.fillStyle = shape.fill === 'currentColor' ? '#111' : shape.fill;
    c.fill(new Path2D(shape.d));
  }
  c.restore();
}

/** Splits text into at most `lines` lines that fit `width`, ending with "…" when cut short. */
function wrapText(c: Context, text: string, width: number, lines: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  out.push(line);
  if (out.length <= lines) return out;
  const kept = out.slice(0, lines);
  return kept.map((text, i) => (i === lines - 1 ? text.replace(/\W*$/, '…') : text));
}

/** Paints a whole card at (x, y). `font` is a CSS font-family list. */
export function paintCard(
  c: Context,
  save: Save,
  x: number,
  y: number,
  w: number,
  h: number,
  font: string,
) {
  const cover = h * 0.58;
  const pad = w * 0.065;
  const logo = w * 0.105;
  const row = y + cover + pad * 0.9;

  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, w * 0.05);
  c.fillStyle = PAPER;
  c.fill();
  c.clip();
  paintCover(c, save, x, y, w, cover);
  paintLogo(c, save.platform, x + pad, row, logo);

  c.textBaseline = 'middle';
  c.fillStyle = INK_SOFT;
  c.font = `500 ${w * 0.05}px ${font}`;
  for (const text of wrapText(c, save.by, w - pad * 3 - logo, 1)) {
    c.fillText(text, x + pad * 1.6 + logo, row + logo / 2);
  }

  c.textBaseline = 'alphabetic';
  c.fillStyle = INK;
  c.font = `600 ${w * 0.07}px ${font}`;
  wrapText(c, save.title, w - pad * 2, 2).forEach((text, i) => {
    c.fillText(text, x + pad, row + pad + logo + w * (0.055 + i * 0.086));
  });
  c.restore();
}

/**
 * Paints with `element`'s own font: right away, and once more when the web font arrives if it
 * wasn't there yet. Returns a function that cancels the second pass.
 */
export function paintWithFont(element: Element, paint: (font: string) => void): () => void {
  const font = getComputedStyle(element).fontFamily;
  const sample = `600 30px ${font}`;
  let cancelled = false;
  paint(font);
  if (!document.fonts.check(sample)) {
    void document.fonts.load(sample).then(
      () => {
        if (!cancelled) paint(font);
      },
      () => undefined, // The fallback font stays.
    );
  }
  return () => {
    cancelled = true;
  };
}
