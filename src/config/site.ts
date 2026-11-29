/**
 * Single source of truth for site identity and deployment.
 * Change values here only — astro.config.mjs and all pages read from this file.
 *
 * Trademark rule: `name` and `customDomain` must NOT contain vendor marks ("Microsoft", "Azure", "CompTIA", "A+").
 */
export const SITE = {
  /** Site name. Must not contain vendor marks such as "Microsoft", "Azure" or "CompTIA" (trademark rule). */
  name: 'Get Prepped',
  description:
    'Free, original practice questions for IT certification exams, with explanations for every answer.',

  /** GitHub Pages deployment (used while there is no custom domain). */
  githubUser: 'StoyanKYM',
  /** Author's GitHub profile, linked from the home page. */
  githubProfile: 'https://github.com/StoyanKYM',
  repo: 'get-prepped',

  /** Set to e.g. 'example.com' once the domain is bought; then base becomes '/'. */
  customDomain: null as string | null,

  /** Default UI language. Add 'bg' later in src/i18n. */
  defaultLocale: 'en' as const,
} as const;

/** The footer disclaimer is built from exams.yaml (vendor + trademarkNotice): see src/lib/disclaimer.ts. */

/** Absolute origin used for canonical URLs, sitemap and Open Graph. */
export function siteOrigin(): string {
  return SITE.customDomain
    ? `https://${SITE.customDomain}`
    : `https://${SITE.githubUser}.github.io`;
}

/** Path prefix the site is served under. */
export function siteBase(): string {
  return SITE.customDomain ? '/' : `/${SITE.repo}`;
}
