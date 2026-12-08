// Imports the phpgrid.com documentation and examples index into src/data/docs.json.
//
//   npm run import-docs
//
// The site has no sitemap, so the method pages come from the documentation sidebar.
// Pages are fetched one at a time with a short pause, to be gentle with the site.
import { writeFileSync } from 'node:fs';
import { parseDocPage, parseExampleIndex, parseSidebar, type DocPage, type SidebarEntry } from './lib/doc-page.js';

const SITE = 'https://phpgrid.com';
const OUT = new URL('../src/data/docs.json', import.meta.url);
const PAUSE_MS = 300;
// Two pages, because a page's own entry in the sidebar is not a link.
const SIDEBAR_PAGES = ['set_col_edittype', 'set_col_readonly'];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': 'phpgrid-mcp docs import (+https://github.com/phpcontrols/phpgrid-mcp)' } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

const docUrl = (slug: string) => `${SITE}/documentation/${slug}/`;

async function main(): Promise<void> {
  const entries = new Map<string, SidebarEntry>();
  for (const slug of SIDEBAR_PAGES) {
    for (const entry of parseSidebar(await get(docUrl(slug)))) entries.set(entry.slug, entry);
  }
  if (entries.size < 50) throw new Error(`only ${entries.size} sidebar entries: has the page layout changed?`);

  const pages: Array<SidebarEntry & DocPage & { url: string }> = [];
  const failed: string[] = [];
  for (const entry of entries.values()) {
    try {
      pages.push({ ...entry, ...parseDocPage(await get(docUrl(entry.slug))), url: docUrl(entry.slug) });
    } catch (e) {
      failed.push(`${entry.slug}: ${(e as Error).message}`);
    }
    await sleep(PAUSE_MS);
  }

  const examples = parseExampleIndex(await get(`${SITE}/example/`), SITE);
  if (examples.length < 50) throw new Error(`only ${examples.length} examples on /example/: has the page layout changed?`);

  const methods = pages.filter((p) => p.method);
  const guides = pages.filter((p) => !p.method);
  const data = {
    source: SITE,
    imported: new Date().toISOString().slice(0, 10),
    methods: Object.fromEntries(methods.map(({ method, slug, label, ...rest }) => [method, { slug, label, ...rest }])),
    guides: guides.map(({ method, ...rest }) => rest),
    examples,
  };
  writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n');

  console.log(`Imported ${methods.length} method pages, ${guides.length} guides, ${examples.length} examples -> src/data/docs.json`);
  if (failed.length) {
    console.error(`Failed:\n  ${failed.join('\n  ')}`);
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
