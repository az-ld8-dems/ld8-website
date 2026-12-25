// Follows the site's own links from the homepage, as a visitor clicking through would, and compares what it reached with every page the
// site publishes: the routes in src/pages/ and the sitemap (EmDash's published entries). For the smoke test and tools/links.ts.
import { globSync } from 'node:fs';

export interface Crawl {
  /** Pages reached by clicking, in the order they were found. */
  reached: string[];
  /** Published pages that no reached page links to. */
  unlinked: string[];
  /** Links to pages of the site that don't answer 200. */
  broken: { path: string; from: string; status: number }[];
}

export async function crawl(base: string): Promise<Crawl> {
  const { origin } = new URL(base);
  const foundOn = new Map([['/', '/']]);
  const reached: string[] = [];
  const broken: Crawl['broken'] = [];
  // A Map can grow while it is iterated: pages found on the way are visited in turn.
  for (const [path, from] of foundOn) {
    const res = await fetch(origin + path);
    if (res.status !== 200) {
      broken.push({ path, from, status: res.status });
      continue;
    }
    reached.push(path);
    if (!res.headers.get('content-type')?.includes('text/html')) continue;
    for (const link of linksIn(await res.text(), res.url)) {
      // Downloads and the admin are under /_emdash/: not pages of the site.
      if (link.origin !== origin || link.pathname.startsWith('/_emdash')) continue;
      const target = normalize(link.pathname);
      if (!foundOn.has(target)) foundOn.set(target, path);
    }
  }
  const published = new Set([...routes(), ...(await sitemap(origin))]);
  // The "home" entry only holds the homepage's photo: its address redirects to /.
  published.delete('/home');
  return { reached, unlinked: [...published].filter((path) => !foundOn.has(path)).sort(), broken };
}

const normalize = (path: string) => path.replace(/\/+$/, '') || '/';

function linksIn(html: string, page: string): URL[] {
  return [...html.matchAll(/<a\s[^>]*?href="([^"]*)"/g)].flatMap(([, href = '']) => {
    const url = URL.parse(href.replaceAll('&amp;', '&'), page);
    return url ? [url] : [];
  });
}

/** The pages with a file of their own in src/pages/ (not the 404 page, nor the [slug] templates, whose entries the sitemap lists). */
function routes(): string[] {
  return globSync('**/*.astro', { cwd: new URL('../../src/pages/', import.meta.url).pathname })
    .filter((file) => file !== '404.astro' && !file.includes('['))
    .map((file) => normalize(`/${file.replace(/\.astro$/, '').replace(/(^|\/)index$/, '')}`));
}

/** Every address in the site's sitemap, which is an index of one sitemap per collection. */
async function sitemap(origin: string): Promise<string[]> {
  const locations = async (path: string) => {
    const res = await fetch(origin + path);
    if (!res.ok) throw new Error(`${path} answered ${res.status}`);
    return [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc = '']) => new URL(loc).pathname);
  };
  const pages: string[] = [];
  for (const collection of await locations('/sitemap.xml')) pages.push(...(await locations(collection)));
  return pages.map(normalize);
}
