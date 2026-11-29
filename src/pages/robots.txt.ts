import type { APIRoute } from 'astro';
import { withBase } from '@/lib/url';

/** robots.txt: keep question/answer data files out of search results. */
export const GET: APIRoute = ({ site }) => {
  const sitemap = new URL(withBase('/sitemap-index.xml'), site).href;
  const body = [
    'User-agent: *',
    `Disallow: ${withBase('/*/questions.json')}`,
    'Allow: /',
    '',
    `Sitemap: ${sitemap}`,
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
