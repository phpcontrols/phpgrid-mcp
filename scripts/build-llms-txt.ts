// Builds llms.txt and llms-full.txt (https://llmstxt.org) for phpgrid.com from the same data the MCP
// server uses. Upload both to the site root. Usage: npm run llms-txt [-- --out=llms]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadData, type ApiMethod, type Data } from '../src/lib/data.js';
import { describeEditions, methodAvailability } from '../src/lib/editions.js';
import { editionsGuide, installGuide } from '../src/lib/guides.js';

const SITE = 'https://phpgrid.com';
const MAX_SUMMARY = 160;

const outArg = process.argv.find((a) => a.startsWith('--out='));
const outDir = outArg ? outArg.slice('--out='.length) : 'llms';

function firstSentence(text: string): string {
  const flat = text.replace(/\s+/g, ' ').replace(/^[-*]\s*/, '').trim();
  const end = flat.search(/[.!?](\s|$)/);
  const sentence = end > 0 ? flat.slice(0, end + 1) : flat;
  return sentence.length > MAX_SUMMARY ? `${sentence.slice(0, MAX_SUMMARY - 1).trimEnd()}…` : sentence;
}

function methodLine(data: Data, m: ApiMethod): string {
  const doc = data.docs.methods[m.name];
  const summary = firstSentence(doc?.description || m.comment || '');
  const editions = describeEditions(data, methodAvailability(data, m.name).editions);
  const name = doc ? `[${m.name}](${doc.url})` : m.name;
  return `- ${name}: \`${m.signature}\`${summary ? ` ${summary}` : ''} Editions: ${editions}.`;
}

function llmsTxt(data: Data): string {
  const guides = data.docs.guides.map((g) => `- [${g.title}](${g.url})`);
  const examples = data.docs.examples.map((e) => `- [${e.title}](${e.url})${e.paid ? ' (paid editions)' : ''}`);
  return `# phpGrid

> phpGrid is a PHP datagrid component: a few lines of PHP turn a SQL query or table into an editable,
> searchable, sortable and exportable grid (jqGrid-based) with CRUD, master/detail, subgrids, grouping
> and conditional formatting. Current version: ${data.version}. Class \`phpCtrl\\C_DataGrid\`.

- Basic use: \`require_once("phpGrid/conf.php"); $dg = new C_DataGrid("SELECT * FROM orders", "orderNumber", "orders"); $dg->display();\`
  The constructor takes the SQL, the primary key and the table name. Database settings go in conf.php.
- Editions: phpGrid Lite is free and MIT-licensed (https://github.com/phpcontrols/phpgrid-lite). Basic, Professional,
  Premium and Ultimate are paid; some features need a given edition (see Editions below).
- Only call methods listed under "API reference". Method names are snake_case and start with set_, enable_ or get_.
- An MCP server with this reference, an edition checker and a page generator: \`npx -y phpgrid-mcp@latest\`.

## Docs

- [Editions and features](${SITE}/llms-full.txt): which edition each feature needs (in llms-full.txt)
${guides.join('\n')}

## API reference

${data.methods.filter((m) => data.docs.methods[m.name] || m.comment).map((m) => methodLine(data, m)).join('\n')}

## Examples

${examples.join('\n')}

## Optional

- [llms-full.txt](${SITE}/llms-full.txt): every method's full documentation, the editions table and the install guide in one file
- [Pricing and downloads](${SITE}/download/)
`;
}

function llmsFull(data: Data): string {
  const methods = data.methods.map((m) => {
    const doc = data.docs.methods[m.name];
    const editions = describeEditions(data, methodAvailability(data, m.name).editions);
    const body = doc?.markdown || m.comment || '';
    const source = doc ? `\n\nSource: ${doc.url}` : '';
    return `## ${m.signature}\n\nEditions: ${editions}\n\n${body.trim()}${source}`;
  });
  return `# phpGrid ${data.version}: full reference

> Generated from the phpGrid source and ${data.docs.source} (docs imported ${data.docs.imported}).

${editionsGuide(data).replace(/^# /, '## ')}
${installGuide(data).replace(/^# /m, '## ').replace(/^## (?!Installing)/gm, '### ')}
# API reference: C_DataGrid methods

${methods.join('\n\n')}
`;
}

const data = loadData();
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'llms.txt'), llmsTxt(data));
writeFileSync(join(outDir, 'llms-full.txt'), llmsFull(data));
console.log(`Wrote ${outDir}/llms.txt and ${outDir}/llms-full.txt (${data.methods.length} methods, phpGrid ${data.version})`);
