/**
 * The abstract background art, as SVG markup. scripts/og-images.ts (npm run images) renders it to
 * public/backgrounds/waves-{1200,2400}.webp and uses it in the Open Graph images.
 *
 * A fan of thin curves that sweeps in from the left, converges into a soft "valley"
 * and fans out again to the right, with a light ribbon surface below it.
 * Original artwork, using only the site palette (white, sky, slate). No vendor imagery.
 *
 * Running this file directly writes a preview SVG to the system temp folder, handy for editing the art.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const W = 1600;
const H = 1000;
const N = 34; // number of lines
const FX = 900; // focal point (where the lines bunch together)
const FY = 690;

const r = (n: number) => Math.round(n * 10) / 10;

type P = [number, number];

/** Control points of one curve: left edge → focal valley → right edge. t in 0…1 spreads the lines. */
function pts(t: number): P[] {
  const ly = 250 + t * 980; // left edge: wide fan
  const fy = FY + t * 46; // at the valley: tightly bunched
  const ry = 240 + t * 820; // right edge: rises and fans again
  return [
    [-60, ly],
    [W * 0.22, ly + (fy - ly) * 0.15],
    [FX - 330, fy - 4],
    [FX, fy],
    [FX + 300, fy + 3],
    [W * 0.86, ry + (fy - ry) * 0.35],
    [W + 60, ry],
  ];
}

const xy = (p: P) => `${r(p[0])} ${r(p[1])}`;

function line(t: number): string {
  const p = pts(t);
  return `M ${xy(p[0]!)} C ${xy(p[1]!)}, ${xy(p[2]!)}, ${xy(p[3]!)} C ${xy(p[4]!)}, ${xy(p[5]!)}, ${xy(p[6]!)}`;
}

/** Same curve drawn right-to-left (to close a strip between two neighbouring lines). */
function lineReversed(t: number): string {
  const p = pts(t);
  return `L ${xy(p[6]!)} C ${xy(p[5]!)}, ${xy(p[4]!)}, ${xy(p[3]!)} C ${xy(p[2]!)}, ${xy(p[1]!)}, ${xy(p[0]!)} Z`;
}

type Stop = [offset: number, color: string, opacity?: number];
interface Palette {
  /** Vertical background gradient. */
  sky: Stop[];
  /** Soft light in the top-right corner. */
  glow: Stop[];
  /** Ribbon surface under the lines. */
  surface: Stop[];
  /** Alternating strip tints between lines. */
  stA: Stop[];
  stB: Stop[];
  /** Line strokes (regular / highlight). */
  ln: Stop[];
  hl: Stop[];
}

/**
 * Wallpaper palettes. `classic` is the original art (still used by the Open Graph images);
 * `mist` is the white, cool-gray default page wallpaper; `sky` is the blue one for "moments"
 * (home hero, exam pages, results). All colours come from the site's Sky / Mist ramps.
 */
export const PALETTES = {
  classic: {
    sky: [[0, '#ffffff'], [0.55, '#f8fafc'], [1, '#e2e8f0']],
    glow: [[0, '#e0f2fe', 0.9], [1, '#e0f2fe', 0]],
    surface: [[0, '#bae6fd', 0.35], [1, '#cbd5e1', 0.55]],
    stA: [[0, '#bae6fd', 0.55], [0.56, '#ffffff', 0.6], [1, '#cbd5e1', 0.55]],
    stB: [[0, '#7dd3fc', 0.35], [0.56, '#e0f2fe', 0.45], [1, '#94a3b8', 0.35]],
    ln: [[0, '#7dd3fc', 0.55], [0.55, '#ffffff', 0.95], [1, '#94a3b8', 0.5]],
    hl: [[0, '#ffffff', 0.9], [0.55, '#ffffff', 1], [1, '#e0f2fe', 0.9]],
  },
  mist: {
    sky: [[0, '#ffffff'], [0.5, '#f5f7fb'], [1, '#e1e7ef']],
    glow: [[0, '#e8f0fb', 0.95], [1, '#e8f0fb', 0]],
    surface: [[0, '#d6e2f3', 0.4], [1, '#cdd5e0', 0.6]],
    stA: [[0, '#dbe6f5', 0.6], [0.56, '#ffffff', 0.7], [1, '#d3dae4', 0.55]],
    stB: [[0, '#bfd0ea', 0.35], [0.56, '#f1f5fb', 0.5], [1, '#b6c0ce', 0.35]],
    ln: [[0, '#b4c8e6', 0.6], [0.55, '#ffffff', 0.95], [1, '#aeb8c6', 0.5]],
    hl: [[0, '#ffffff', 0.9], [0.55, '#ffffff', 1], [1, '#eef3fa', 0.9]],
  },
  sky: {
    sky: [[0, '#f6f9fd'], [0.45, '#dce7f7'], [1, '#a8c0e4']],
    glow: [[0, '#ffffff', 0.9], [1, '#ffffff', 0]],
    surface: [[0, '#8fb0de', 0.45], [1, '#6b93cf', 0.6]],
    stA: [[0, '#a8c2e7', 0.6], [0.56, '#f3f7fd', 0.65], [1, '#8ea9d0', 0.55]],
    stB: [[0, '#6b93cf', 0.4], [0.56, '#d6e3f5', 0.5], [1, '#5b7eb4', 0.4]],
    ln: [[0, '#8fb0de', 0.65], [0.55, '#ffffff', 0.95], [1, '#7795c3', 0.55]],
    hl: [[0, '#ffffff', 0.9], [0.55, '#ffffff', 1], [1, '#e3ecf8', 0.9]],
  },
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof PALETTES;

const stops = (list: Stop[]) =>
  list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('');

export function wavesSvg(palette: PaletteName = 'classic'): string {
  const p: Palette = PALETTES[palette];
  // thin strips between neighbouring lines, alternating tints: reads as folded ridges
  const strips: string[] = [];
  for (let i = 0; i < N - 1; i++) {
    const a = i / (N - 1);
    const b = (i + 1) / (N - 1);
    strips.push(`<path d="${line(a)} ${lineReversed(b)}" fill="url(#${i % 2 ? 'stA' : 'stB'})"/>`);
  }

  const paths: string[] = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    // alternate tinted and white strokes so it reads as light catching ridges
    const stroke = i % 3 === 0 ? 'url(#hl)' : 'url(#ln)';
    const width = i % 3 === 0 ? 1.6 : 1.1;
    paths.push(`<path d="${line(t)}" stroke="${stroke}" stroke-width="${width}" fill="none"/>`);
  }
  // ribbon surface: area under the first (top) curve
  const surface = `${line(0)} L ${W + 60} ${H + 60} L -60 ${H + 60} Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops(p.sky)}</linearGradient>
  <radialGradient id="glow" cx="0.82" cy="0.12" r="0.6">${stops(p.glow)}</radialGradient>
  <linearGradient id="surface" x1="0" y1="0" x2="0" y2="1">${stops(p.surface)}</linearGradient>
  <linearGradient id="stA" x1="0" y1="0" x2="1" y2="0">${stops(p.stA)}</linearGradient>
  <linearGradient id="stB" x1="0" y1="0" x2="1" y2="0">${stops(p.stB)}</linearGradient>
  <linearGradient id="ln" x1="0" y1="0" x2="1" y2="0">${stops(p.ln)}</linearGradient>
  <linearGradient id="hl" x1="0" y1="0" x2="1" y2="0">${stops(p.hl)}</linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<rect width="${W}" height="${H}" fill="url(#glow)"/>
<path d="${surface}" fill="url(#surface)"/>
<g>${strips.join('')}</g>
<g>${paths.join('')}</g>
</svg>
`;
}

async function main(): Promise<void> {
  const dir = join(tmpdir(), 'get-prepped');
  await mkdir(dir, { recursive: true });
  for (const name of Object.keys(PALETTES) as PaletteName[]) {
    const file = join(dir, `waves-${name}.svg`);
    await writeFile(file, wavesSvg(name), 'utf8');
    console.log(`✓ ${file}`);
  }
}

if (import.meta.url.endsWith(process.argv[1]?.replaceAll('\\', '/').split('/').pop() ?? '')) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
