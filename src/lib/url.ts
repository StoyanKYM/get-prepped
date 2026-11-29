/**
 * Prefix an internal path with the deployment base (e.g. "/get-prepped").
 * Every internal link and asset path must go through this helper so the site
 * works both on <user>.github.io/<repo>/ and on a custom domain.
 */
export function withBase(path = '/'): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${base}${clean}` || '/';
}
