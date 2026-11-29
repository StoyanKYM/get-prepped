Live: https://stoyankym.github.io/get-prepped/

# Get Prepped — certification practice quizzes

A free, static quiz site with original practice questions for IT certification exams.
Exams: AZ-900 (Azure Fundamentals), CompTIA A+ Core 1 (220-1201) and CompTIA A+ Core 2 (220-1202).

> Not affiliated with or endorsed by CompTIA or Microsoft. CompTIA and A+ are trademarks of CompTIA, Inc.
> Azure and AZ-900 are trademarks of Microsoft Corporation.

The footer text is generated from `vendor` and `trademarkNotice` of the exams that are live in the build.

## Stack

| Layer | Choice |
|---|---|
| Framework | Astro 7 (static output), TypeScript 6 strict |
| Interactive islands | React 19 via `@astrojs/react` (quiz components only) |
| Styling | Tailwind CSS v4 + shadcn/ui, design tokens in `src/styles/global.css` |
| Fonts | Geist Sans / Geist Mono (OFL), self-hosted via Fontsource |
| Hosting | GitHub Pages, deployed by GitHub Actions |

All dependencies are pinned to exact versions (`.npmrc` → `save-exact=true`).

**Deviations from the spec:** the spec said Astro 6. Astro 7 is the current major version, so it is used instead. TypeScript stays on 6.x because `@astrojs/check` does not support TypeScript 7 yet. Notes are converted with `mammoth` (npm) instead of pandoc, so no system install is needed.

## Requirements

- Node.js ≥ 22.23 (tested on 24)
- npm ≥ 10

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Dev server at `http://localhost:4321/get-prepped/` (shows **draft** questions too) |
| `npm run check` | Type-check `.astro` and `.ts` files |
| `npm run validate` | Validate all content (schema + cross-file checks); errors name the file and field |
| `npm test` | Unit tests (Vitest) |
| `npm run test:coverage` | Unit tests with coverage; fails if `scoring.ts` / `shuffle.ts` drop below 100% |
| `npx playwright test` | E2E tests: desktop + mobile against `astro dev`, offline/PWA against a production preview; first run needs `npx playwright install chromium` |
| `npm run build` | Build the static site into `dist/` (**published** questions only) |
| `npm run preview` | Serve `dist/` locally |
| `npm run images` | Regenerate the wallpapers (`public/backgrounds/`), Open Graph images (`public/og/`) and PWA icons (`public/icons/`); re-run after renaming the site or adding an exam |
| `npm run notes` | Convert `notes/<exam>/*.docx` to Markdown in `notes/<exam>/md/` (images in `notes/<exam>/media/`) |
| `npm run ci` | check + validate + coverage + build in one go |

## Project layout

```
src/
  config/site.ts          site name, GitHub user/repo, custom domain: change these in one place
  content.config.ts       content collections (schemas come from lib/schema.ts)
  content/exams.yaml      one entry per exam (id, domains, weights, duration)
  content/questions/<exam>/<domain>/*.yaml   one question per file
  i18n/                   UI strings (en.ts); add bg.ts later with the same keys
  lib/schema.ts           Zod schemas, shared by Astro and the validator
  lib/scoring.ts          all scoring (pure functions)
  lib/shuffle.ts          seeded Fisher–Yates
  lib/storage.ts          versioned localStorage ("certquiz:v1"): progress, last answer per question (shown on Review)
  lib/exam.ts             exam assembly (domain quotas, largest remainder), timer helpers
  lib/prepare.ts          per-session shuffling of options/items, ordering start order
  lib/dnd/                drag-and-drop adapter over @dnd-kit/react (the only place that imports it)
  lib/quiz-data.ts        builds /<exam>/questions.json (Markdown → HTML, drafts filtered)
  components/quiz/        QuizEngine (practice), ExamEngine (exam), ReviewApp, Timer, QuestionRenderer, ResultsByDomain, ProgressPanel
  components/questions/   SingleChoice, MultipleChoice, Categorize, Ordering, Matching, Hotspot, Explanation
  components/ui/          shadcn components
  pages/                  index, [exam]/{index,practice,exam,review}, [exam]/questions.json, about, legal, 404, robots.txt
public/diagrams/<exam>/   SVG diagrams for hotspot questions
scripts/
  validate-content.ts     CI content checks
  docx-to-md.ts           notes conversion (mammoth)
  og-images.ts            OG images + PWA icons (sharp, no external service)
  vitest.mjs              runs Vitest with a normalised Windows drive letter (see below)
tests/unit/               Vitest
tests/e2e/                Playwright (desktop + mobile)
tests/e2e-pwa/            Playwright offline test (production build)
notes/                    raw study notes, one folder per exam (az-900/, comptia-a-plus-core-1/, comptia-a-plus-core-2/): git-ignored, never published
```

## Configuration

Everything about the site's identity lives in [`src/config/site.ts`](src/config/site.ts):

- `name`: placeholder `SITE_NAME` until the real name is chosen. It must not contain "Microsoft" or "Azure".
- `githubUser`, `repo`: used for `https://<user>.github.io/<repo>/` while there is no custom domain.
- `customDomain`: set it (and add `public/CNAME`) once a domain is bought; `base` then becomes `/`.

## Exam mode

- **Length:** `examQuestions` in `exams.yaml` (40 for AZ-900) is the default; 10 / 20 / 50 are offered too, capped at what is
  published. The time limit is `examMinutes`. With 40 questions AZ-900 splits 11 / 16 / 13 by domain.
- **Fixed tests:** questions with `set: 1`, `set: 2`… form fixed tests. The setup screen then offers Test 1 / Test 2 /
  Random. A fixed test always has all of its questions (new order each time), so attempts can be compared on the Review page.
  A+ Core 1 has two fixed tests of 45 questions (45 minutes, the real exam's pace of 1 minute per question), split
  6 / 10 / 11 / 5 / 13 by the weights 13 / 23 / 25 / 11 / 28 %. A+ Core 2 works the same way: split 13 / 13 / 10 / 9 by
  the weights 28 / 28 / 23 / 21 %, passing score 700. The validator warns if a test does not follow the weights.
- **Content QA:** an e2e test answers every question (drafts included) and fails if any can't be answered fully correctly.
- **Domain split:** the midpoint of each weight range, normalised to 100% (AZ-900 midpoints add up to 97.5%), rounded
  with the largest-remainder method, so each domain is within ±1 question of its exact share. If a domain has too few
  questions, the others fill the gap and the setup screen says so.
- **During the exam:** question map, Flag for review, previous/next, submit with a confirmation that lists unanswered and
  flagged questions. Answers and explanations are shown only after submitting.
- **Timer:** based on the wall clock. The exam is saved after every change (`certquiz:v1:active-exam`), so a reload
  offers "Resume exam". If time ran out while the tab was closed, the exam is submitted on the next visit.
- **Scoring:** all-or-nothing by default (partial credit optional). Results show a linear **estimate** on the vendor's
  scale (`scoreMin`–`scoreMax`: AZ-900 0–1000, A+ 100–900 with 675 to pass),
  pass/fail against `passingScore`, results by domain and every question with its explanation.

## Offline (PWA)

`@vite-pwa/astro` 2.x generates a service worker in production builds. After one online visit, all study pages,
`questions.json`, diagrams and fonts work offline. The service worker is not active in `astro dev`.
Note: v2 of the integration uses a named export (`AstroPWAIntegration`) and `generateSW` options. Those are
the options in `astro.config.mjs`, not the older `workbox` key.

## Design system: "glass on wallpaper"

Minimal, abstract and soft: translucent white "glass" surfaces over an original wave wallpaper, light blue, white and
cool gray. Everything lives in `src/styles/global.css` as CSS variables, exposed to Tailwind via `@theme`.
Components never use hex values directly.

- **Palette:** a Sky ramp (`--sky-50…900`, base `--sky-500` #6b93cf, sampled from the blue wallpaper) and cool Mist
  grays (`--mist-50…900`). The old semantic names (`--primary`, `--surface`, `--border`, `--text-muted`, `--correct`, …)
  are mapped onto the ramps, so components did not need renaming.
  - **Contrast:** #6b93cf is only about 3:1 on white, so it is used for glows, focus rings and fills. Text and
    primary buttons use `--sky-700` (6.4:1).
  - **Feedback colours:** desaturated green and red, both at least 5.4:1. They appear only on answer states and
    badges, and always come with ✓ / ✕ and text.
  - **Logo:** keeps its original colour (`--color-logo` #0369a1).
- **Type:**
  - *Geist* everywhere. Display text is Geist **700** with tight −0.04em tracking: page titles, the score, the
    dialog title. Question prompts are Geist 600 at −0.02em, and body and UI text use Geist 400–600.
  - *Geist Mono* for eyebrows, the timer, counters and the question map, with tabular numbers.
  - Both are self-hosted with Fontsource. Geist 400, 600 and 700 are preloaded, which brings CLS to 0.
- **Glass:** `.glass` (pills, icon buttons), `.glass-strong` / `.sheet` (navbar, cards, the quiz sheet; 76% white) and
  `.glass-solid` (86%, long reading). Each has a 1px white edge, an inset top highlight and a soft blue-black shadow
  with negative spread.
  - **No `backdrop-filter` on persistent layers.** Measured with Lighthouse (mobile, no GPU raster), it cost
    1–2 s of main-thread time, even on the small sticky navbar.
  - Only the exam dialog's backdrop blurs, because it is on screen for a moment.
- **Wallpapers:** original art from `scripts/waves.ts`, in two palettes:
  - `mist` (white wave): the default;
  - `sky` (blue wave): the home hero, exam pages and the results screen.

  `npm run images` renders `public/backgrounds/{mist,sky}-{1200,2400}.webp` plus tiny pre-blurred
  `{mist,sky}-blur.webp` for practice and exam pages (a soft wash at no runtime cost).
- **Background layers** (`BaseLayout` props `backdrop="mist|sky"`, `blur`, `hero`), bottom to top:
  CSS "aurora" orbs as a fallback while the image loads, then the wallpaper, then a white radial veil at the top
  (Next.js-style glow that also keeps titles readable).
- **Shape and motion:**
  - Radii: 6 checkbox, 8 key, 12 input (`rounded-control`), 16 card and answer (`rounded-card`), 24 dialog
    (`rounded-dialog`), pill for buttons, tabs and badges.
  - Easing `--ease-out` (`cubic-bezier(.22,1,.36,1)`): 140ms colour, 220ms lift, 480ms enter.
  - Interactive cards rise 2px (`.lift`); buttons press to scale 0.97; focus is a 3px sky ring.
  - `prefers-reduced-motion` turns transitions and animations off.
- **Layout:**
  - Floating pill navbar, sticky 16px from the top.
  - Library pages up to 1120px wide; exam, practice and results 760px.

A `.dark` block is prepared but not wired up (dark mode is out of MVP scope). Geist on Fontsource ships the Latin
subset only; when Bulgarian is added, Cyrillic text falls back to `system-ui`.

## shadcn/ui

`components.json` is configured for this project. The shadcn registry was unreachable when the project
was set up, so `Button` was added by hand following the shadcn template and adapted to the design tokens.
New components can be added with `npx shadcn@latest add <name>`. After adding one, replace shadcn's default
colour classes (`bg-primary-foreground`, etc.) with the project tokens.

## Writing questions

**See [EDITOR_GUIDE.md](EDITOR_GUIDE.md)** (in Bulgarian) for templates of all six question types, hotspot
calibration, content rules and how to add a new exam. Summary:

1. `npm run notes` converts the .docx notes to Markdown.
2. New questions are written **only** from the notes, as YAML files in
   `src/content/questions/<exam>/<domain>/`, with `status: draft`.
   Facts that are wrong in the notes are corrected from the official sources (Microsoft Learn, CompTIA objectives) and flagged for review.
3. Review the drafts in `npm run dev` (drafts show a "Draft" badge), then change them to `status: published`.
4. `npm run validate && npm test` → push to `main` → GitHub Actions deploys.

Question format: see any file in `src/content/questions/az-900/concepts/`. The schema is in
[`src/lib/schema.ts`](src/lib/schema.ts). Prompts and explanations are Markdown; for multiple choice,
`selectCount` must equal the number of correct answers.

### Question types at a glance

| Type | Key fields | No-drag alternative |
|---|---|---|
| `single` | `options`, `correct: id` | radio buttons |
| `multiple` | `options`, `correct: [ids]`, optional `selectCount` | checkboxes |
| `categorize` | `categories`, `items[].category` | "Move to…" menu on every item |
| `ordering` | `steps`: **file order is the correct order** | ↑ / ↓ buttons on every row |
| `matching` | `left`, `right` (may include extra distractors), `pairs: [[left, right]]` | click left, then right (no drag at all) |
| `hotspot` | `svg`, `zones`, `correct: [zone ids]` | zones are buttons: click, tap, Enter / Space |

Drag and drop uses `@dnd-kit/react` through `src/lib/dnd/`: mouse, touch (press ~250 ms so swiping still
scrolls) and keyboard (Space on the grip, arrows to move). The PBQ components and the library are
lazy-loaded, so sessions with only single/multiple choice questions don't download them.

### Hotspot diagrams and zones

1. Put an SVG with a `viewBox` in `public/diagrams/<exam>/` (site palette: grey lines, blue accent, white).
   Avoid labels that give the answer away.
2. In the question, `svg: diagrams/<exam>/<file>.svg` and one zone per clickable area, in **% of the
   diagram's width/height**: `rect: [x, y, w, h]`, `circle: [cx, cy, r]` (r in % of width),
   `polygon: [x1, y1, x2, y2, …]`. Later zones are on top of earlier ones.
3. Each zone `label` is what screen readers announce. Describe the position, not the answer.
4. Open the practice page with `?debug=1` to see every zone outlined with its id while you calibrate.

### How answers are scored

All scoring is in [`src/lib/scoring.ts`](src/lib/scoring.ts).
Practice uses partial credit: multiple choice and hotspot score (correct picks − wrong picks) ÷ number of correct answers, never below 0;
categorize scores the share of items in the right category, matching the share of correct pairs, and ordering the share of steps in the exact right position.
Exam mode is all-or-nothing by default. The score is a linear **estimate** on the exam's scale; real exams use a different, non-linear scale.

### Where answers live

Questions are served as a separate static file, `/<exam>/questions.json`, which only the quiz island loads.
They are not rendered into page HTML, and `robots.txt` disallows the file. Anyone can still open it directly,
because there is no way to fully hide answers on a static site.

## Windows note

On Windows, Vitest fails with "Cannot read properties of undefined (reading 'config')" when the terminal's
working directory has a lowercase drive letter (`c:…`, common in VS Code). `npm test` goes through
`scripts/vitest.mjs`, which fixes this. Use the npm scripts rather than `npx vitest`.

## Roadmap

- [x] **Phase 0: foundation:** Astro + React + Tailwind + shadcn, tokens, layout, disclaimer footer, CI deploy workflow
- [x] **Phase 1: MVP:** question schema + validation, single/multiple choice, practice mode, explanations, local progress, tests in CI
- [x] **Phase 2: PBQ:** categorize, ordering, matching, hotspot (each with a no-drag alternative)
- [x] **Phase 3: exam experience:** timed exam mode, flag for review, review page, results by domain, SEO, PWA
- [x] **Phase 4: scale:** a new exam needs only an `exams.yaml` entry and a question folder; the footer disclaimer,
  header, pages, sitemap and OG image are generated from it. An exam with no published questions is hidden in production.
- [x] **Second exam:** CompTIA A+ Core 1 (220-1201): 90 questions in two fixed tests, per-exam score scale and display code.
- [x] **Third exam:** CompTIA A+ Core 2 (220-1202): 90 questions in two fixed tests. All 245 questions are published.

## Content rules

Questions are original and written from the author's notes, mapped to the public skills outline.
Real exam questions ("brain dumps") are never used or reproduced.
