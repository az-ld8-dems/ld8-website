// Crawls a running site from its homepage and lists the published pages nothing links to, and broken links between its pages.
// Worth a run after publishing a page in the admin, which no test here sees. It only reads public pages.
// Usage: npm run links -- --url https://azld8cures.com
import { parseArgs } from 'node:util';
import { crawl } from './lib/crawl.ts';

const { values: args } = parseArgs({ options: { url: { type: 'string' } } });
if (!args.url) {
  console.error('usage: npm run links -- --url https://your-site');
  process.exit(2);
}
const { reached, unlinked, broken } = await crawl(args.url);
for (const path of unlinked) console.error(`✗ no page links to ${path}`);
for (const link of broken) console.error(`✗ the link to ${link.path} on ${link.from} answered ${link.status}`);
console.log(`${reached.length} pages reached by clicking, ${unlinked.length} unlinked, ${broken.length} broken links`);
if (unlinked.length > 0 || broken.length > 0) process.exitCode = 1;
