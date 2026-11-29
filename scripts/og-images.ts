/**
 * Generate static images (no external service, no runtime cost):
 *  - public/og/default.png and public/og/<exam>.png   Open Graph previews, 1200×630
 *  - public/icons/*.png                                PWA / home-screen icons
 *  - public/backgrounds/{mist,sky}-{1200,2400}.webp    page wallpapers (art from scripts/waves.ts)
 *
 *   npm run images
 *
 * Re-run after changing the site name (src/config/site.ts) or adding an exam.
 * The images use only the site palette and text: no vendor logos.
 */
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { parse } from 'yaml';
import { SITE } from '../src/config/site.ts';
import { wavesSvg } from './waves.ts';

const OUT_OG = join('public', 'og');
const OUT_ICONS = join('public', 'icons');
const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Graduation-cap logo (lucide "graduation-cap", ISC licence), same as public/favicon.svg. */
const CAP = [
  'M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z',
  'M22 10v6',
  'M6 12.5V16a6 3 0 0 0 12 0v-3.5',
];
const logo = (x: number, y: number, size: number) => `
  <g transform="translate(${x} ${y}) scale(${size / 32})">
    <rect width="32" height="32" rx="7" fill="#0369A1"/>
    <g transform="translate(4 4)" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      ${CAP.map((d) => `<path d="${d}"/>`).join('')}
    </g>
  </g>`;

/** The wave art as a nested <svg>, placed in a band at the bottom of the image. */
const wavesBand = (y: number, h: number) =>
  wavesSvg().replace('<svg xmlns="http://www.w3.org/2000/svg"', `<svg x="0" y="${y}" width="1200" height="${h}"`);

function ogSvg(title: string, subtitle: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="1"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="#FFFFFF"/>
  ${wavesBand(310, 320)}
  <rect x="0" y="309" width="1200" height="90" fill="url(#fade)"/>
  ${logo(80, 56, 56)}
  <text x="156" y="95" font-family="${FONT}" font-size="30" font-weight="600" fill="#0F172A">${esc(SITE.name)}</text>
  <text x="80" y="225" font-family="${FONT}" font-size="76" font-weight="700" letter-spacing="-1.5" fill="#0F172A">${esc(title)}</text>
  <text x="80" y="280" font-family="${FONT}" font-size="32" fill="#475569">${esc(subtitle)}</text>
</svg>`;
}

function iconSvg(size: number, padding: number): string {
  const inner = size - padding * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${padding ? '#0369A1' : 'none'}"/>
  ${logo(padding, padding, inner)}
</svg>`;
}

async function png(svg: string, file: string): Promise<void> {
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(file);
  console.log(`✓ ${file}`);
}

async function main(): Promise<void> {
  await mkdir(OUT_OG, { recursive: true });
  await mkdir(OUT_ICONS, { recursive: true });
  await mkdir(join('public', 'backgrounds'), { recursive: true });
  // Raster (WebP) on purpose: Chrome rasterises SVG backgrounds on the main thread, which
  // cost ~1 s of blocking time on slow phones. WebP decodes off the main thread.
  for (const palette of ['mist', 'sky'] as const) {
    for (const width of [1200, 2400]) {
      const file = join('public', 'backgrounds', `${palette}-${width}.webp`);
      await sharp(Buffer.from(wavesSvg(palette)), { density: 72 * (width / 1600) })
        .resize(width)
        .webp({ quality: 82 })
        .toFile(file);
      console.log(`✓ ${file}`);
    }
    // Pre-blurred wash for practice / exam pages: a CSS filter: blur(40px) on a full-screen
    // layer is rasterised on the CPU on phones without GPU raster; a small blurred image is free.
    const blurFile = join('public', 'backgrounds', `${palette}-blur.webp`);
    await sharp(Buffer.from(wavesSvg(palette)), { density: 72 * (800 / 1600) })
      .resize(800)
      .blur(18)
      .webp({ quality: 80 })
      .toFile(blurFile);
    console.log(`✓ ${blurFile}`);
  }

  await png(ogSvg('Practice for IT certifications', 'Original questions with an explanation for every answer'), join(OUT_OG, 'default.png'));

  const exams = parse(await readFile(join('src', 'content', 'exams.yaml'), 'utf8')) as { id: string; code?: string; title: string }[];
  for (const exam of exams) {
    await png(ogSvg(`Practice for ${exam.code ?? exam.id.toUpperCase()}`, 'Original questions, explanations and mock exams'), join(OUT_OG, `${exam.id}.png`));
  }

  await png(iconSvg(192, 0), join(OUT_ICONS, 'icon-192.png'));
  await png(iconSvg(512, 0), join(OUT_ICONS, 'icon-512.png'));
  await png(iconSvg(512, 96), join(OUT_ICONS, 'maskable-512.png')); // safe zone for Android masks
  await png(iconSvg(180, 18), join(OUT_ICONS, 'apple-touch-icon.png'));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
