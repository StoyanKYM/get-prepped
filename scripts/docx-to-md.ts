/**
 * Convert study notes (.docx) to Markdown so questions can be written from them.
 *
 *   npm run notes                              → converts every notes/<exam>/*.docx
 *   npm run notes -- notes/az-900/file.docx    → one file
 *
 * Notes are kept in one folder per exam (notes/az-900/, notes/comptia-a-plus-core-1/, …).
 * Output: notes/<exam>/md/<name>.md and notes/<exam>/media/<name>/imageN.<ext>.
 * Uses mammoth (pure JS) instead of pandoc so no extra system install is needed.
 * notes/ is git-ignored: nothing here is ever published.
 */
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import mammoth from 'mammoth';

const NOTES = resolve('notes');

function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\.docx$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function convert(file: string): Promise<void> {
  const name = slug(basename(file));
  const examDir = dirname(file);
  const OUT_MD = join(examDir, 'md');
  await mkdir(OUT_MD, { recursive: true });
  const mediaDir = join(examDir, 'media', name);
  await mkdir(mediaDir, { recursive: true });
  let n = 0;

  // convertToMarkdown exists at runtime (deprecated upstream) but is missing from mammoth's typings.
  const { convertToMarkdown } = mammoth as unknown as { convertToMarkdown: typeof mammoth.convertToHtml };
  const result = await convertToMarkdown(
    { path: file },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        n += 1;
        const ext = image.contentType.split('/')[1]?.replace('jpeg', 'jpg') ?? 'bin';
        const target = join(mediaDir, `image${n}.${ext}`);
        await writeFile(target, await image.read());
        return { src: relative(OUT_MD, target).replaceAll('\\', '/'), alt: `image ${n}` };
      }),
    },
  );

  const markdown = result.value
    .replace(/<a id="[^"]*"><\/a>/g, '') // Google Docs heading anchors
    .replace(/\\([.\-()!_[\]#+*])/g, '$1'); // over-escaped punctuation (notes are for reading, not re-rendering)

  const out = join(OUT_MD, `${name}.md`);
  await writeFile(out, markdown, 'utf8');
  const warnings = result.messages.filter((m) => m.type === 'warning').length;
  console.log(`✓ ${basename(file)} → ${relative('.', out)} (${n} images, ${warnings} warnings)`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let files = args.map((f) => resolve(f));
  if (files.length === 0) {
    for (const entry of await readdir(NOTES, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = join(NOTES, entry.name);
      files.push(...(await readdir(dir)).filter((f) => extname(f) === '.docx').map((f) => join(dir, f)));
    }
  }
  files = files.filter((f) => !basename(f).startsWith('~$')); // Word lock files

  if (files.length === 0) {
    console.error('No .docx files found in notes/<exam>/.');
    process.exit(1);
  }
  for (const f of files) await convert(f);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
