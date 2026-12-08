// The tools, resources and prompt phpgrid-mcp offers.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { checkCode, suggest } from './lib/check.js';
import { EDITION_ORDER, type Data, type EditionId } from './lib/data.js';
import { describeEditions, methodAvailability } from './lib/editions.js';
import { exampleDetail, footer, methodDetail, methodSummary } from './lib/format.js';
import { generateGrid } from './lib/generate.js';
import { search, tokens } from './lib/search.js';
import { lintPhp } from './lib/php-lint.js';
import { editionsGuide, installGuide } from './lib/guides.js';

const text = (body: string) => ({ content: [{ type: 'text' as const, text: body }] });
const edition = z.enum(EDITION_ORDER as [EditionId, ...EditionId[]]);
const editionHelp = 'phpGrid edition the code must run on: lite (free), basic, professional, premium or ultimate. Leave out if unknown.';

export function register(server: McpServer, data: Data): void {
  server.registerTool('search_docs', {
    title: 'Search phpGrid docs',
    description: 'Find phpGrid (C_DataGrid) methods and examples for a task, in plain words: "dropdown from a lookup table", "export to pdf", "master detail". Returns signatures, which editions have them, and matching demos. Use get_method for full details.',
    inputSchema: { query: z.string().min(2).describe('What you want the grid to do'), edition: edition.optional().describe(editionHelp) },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ query, edition: ed }) => {
    const result = search(data, query, ed);
    if (!result.methods.length && !result.examples.length) return text(`Nothing found for "${query}". Try other words, or list all methods with the phpgrid://api resource.${footer(data)}`);
    const methods = result.methods.map((m, i) => `${i + 1}. ${methodSummary(data, m.method)}${m.inEdition === false ? `\n  ⚠ not in ${ed}` : ''}`);
    const examples = result.examples.map((e) => (e.example
      ? `- ${e.example.file}: ${e.example.title}${e.example.lite ? '' : ' (full version)'}`
      : `- ${e.link!.title}: ${e.link!.url}`));
    return text(`### Methods\n${methods.join('\n')}${examples.length ? `\n\n### Examples\n${examples.join('\n')}` : ''}${footer(data)}`);
  });

  server.registerTool('get_method', {
    title: 'Get a phpGrid method',
    description: 'Full reference for one C_DataGrid method: exact signature from the phpGrid source, description, parameters, remarks and code examples from phpgrid.com, which editions have it, and the demos that use it.',
    inputSchema: { name: z.string().describe('Method name, e.g. set_col_edittype. "__construct" for new C_DataGrid(...)') },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ name }) => {
    const clean = name.replace(/[()$\s]/g, '').replace(/^.*->/, '');
    const method = data.byName.get(clean.toLowerCase()) ?? (/^(c_datagrid|constructor|new)$/i.test(clean) ? data.byName.get('__construct') : undefined);
    if (method) return text(methodDetail(data, method) + footer(data));
    if (data.docs.methods[clean]) return text(`${clean}() is documented on phpgrid.com (${data.docs.methods[clean].url}) but is not in phpGrid ${data.version}. Don't use it.${footer(data)}`);
    const hint = suggest(data, clean);
    return text(`C_DataGrid has no method "${clean}".${hint.length ? ` Did you mean: ${hint.join(', ')}?` : ''} Use search_docs to find a method by what it does.${footer(data)}`);
  });

  server.registerTool('get_example', {
    title: 'Get a phpGrid example',
    description: 'PHP code of a runnable phpGrid demo, by file name (e.g. "master_detail.php") or topic (e.g. "inline edit"). Says whether it ships with phpGrid Lite and links the tutorial.',
    inputSchema: { name: z.string().min(2).describe('Demo file name or a few words about it') },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ name }) => {
    const file = name.trim().toLowerCase().replace(/^examples\//, '');
    const exact = data.examples.find((e) => e.file.toLowerCase() === file || e.file.toLowerCase() === `${file}.php`);
    if (exact) return text(exampleDetail(data, exact) + footer(data));
    const words = tokens(name);
    const ranked = data.examples
      .map((e) => ({ e, score: words.filter((w) => tokens(`${e.title} ${e.file.replace(/[_.-]/g, ' ')}`).includes(w)).length }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || Number(b.e.lite) - Number(a.e.lite));
    if (!ranked.length) {
      const fromSearch = search(data, name).examples.find((x) => x.example)?.example;
      if (fromSearch) return text(exampleDetail(data, fromSearch) + footer(data));
      return text(`No demo matches "${name}". Try search_docs.${footer(data)}`);
    }
    const others = ranked.slice(1, 6).map((r) => `- ${r.e.file}: ${r.e.title}`).join('\n');
    return text(exampleDetail(data, ranked[0].e) + (others ? `\n\n### Other matches\n${others}` : '') + footer(data));
  });

  const lookup = z.object({ table: z.string(), key: z.string(), label: z.string() });
  const child = z.object({
    table: z.string(), primaryKey: z.string(),
    foreignKey: z.string().describe('Column in the child table that points to the master row'),
    masterKey: z.string().optional().describe('Column in the master table, if its name differs from foreignKey'),
  });
  server.registerTool('generate_grid', {
    title: 'Generate a phpGrid page',
    description: 'Write a complete, working phpGrid PHP page for a database table: column titles, hidden/read-only/required columns, dropdowns from lookup tables, date/currency/checkbox columns, editing, search, export, master/detail or subgrid. Features the chosen edition lacks are left out and listed. Read the table\'s columns from the project first.',
    inputSchema: {
      table: z.string(), primaryKey: z.string(),
      columns: z.array(z.object({
        name: z.string(), title: z.string().optional(),
        type: z.enum(['text', 'number', 'date', 'datetime', 'time', 'currency', 'boolean', 'email', 'image', 'link']).optional(),
        hidden: z.boolean().optional(), readonly: z.boolean().optional(), required: z.boolean().optional(),
        lookup: lookup.optional().describe('Show a dropdown of key/label from another table (foreign key)'),
      })).optional().describe('Only columns that need settings; all columns are shown anyway'),
      edit: z.object({ mode: z.enum(['FORM', 'INLINE', 'CELL']), permissions: z.string().optional().describe('Letters from CRUD, default "CRUD"') }).optional(),
      search: z.enum(['toolbar', 'advanced', 'global', 'none']).optional(),
      export: z.enum(['EXCEL', 'PDF', 'CSV', 'HTML']).optional(),
      pageSize: z.number().int().positive().optional(),
      caption: z.string().optional(),
      where: z.string().optional().describe('SQL condition to filter rows, e.g. "status = \'Shipped\'"'),
      masterDetail: child.optional(), subgrid: child.optional(),
      theme: z.string().optional(),
      edition: edition.optional().describe(editionHelp),
      confPath: z.string().optional().describe('Path to phpGrid\'s conf.php from the page, default "phpGrid/conf.php" (Lite: "phpGrid_Lite/conf.php")'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async (spec) => {
    try {
      const { code, warnings } = generateGrid(data, spec);
      const notes = warnings.length ? `\n\n### Left out for the ${spec.edition} edition\n${warnings.map((w) => `- ${w}`).join('\n')}` : '';
      return text('```php\n' + code + '```' + notes + footer(data));
    } catch (e) {
      return { ...text((e as Error).message), isError: true };
    }
  });

  server.registerTool('check_code', {
    title: 'Check phpGrid code',
    description: 'Check PHP code that uses phpGrid before showing it: unknown or misspelled methods, wrong argument counts, invalid option values, features the edition lacks, a grid never displayed, missing conf.php or namespace, and a PHP syntax check when php is installed.',
    inputSchema: { code: z.string().min(1).describe('The PHP code'), edition: edition.optional().describe(editionHelp) },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ code, edition: ed }) => {
    const issues = checkCode(data, code, ed);
    const lint = lintPhp(code);
    const lines = issues.map((i) => `- ${i.severity === 'error' ? '❌' : '⚠'}${i.line ? ` line ${i.line}:` : ''} ${i.message}`);
    if (lint.status === 'error') lines.unshift(`- ❌ PHP syntax: ${lint.message}`);
    const lintNote = lint.status === 'skipped' ? '\n\n(PHP syntax not checked: php is not installed here.)' : '';
    const head = lines.length ? `### ${lines.length} issue(s)\n${lines.join('\n')}` : `No problems found${ed ? ` for the ${ed} edition` : ''}.`;
    return text(head + lintNote + footer(data));
  });

  server.registerResource('editions', 'phpgrid://guide/editions', {
    title: 'phpGrid editions', description: 'Which edition (Lite, Basic, Professional, Premium, Ultimate) has which feature, with prices.', mimeType: 'text/markdown',
  }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: editionsGuide(data) }] }));

  server.registerResource('install', 'phpgrid://guide/install', {
    title: 'Installing phpGrid', description: 'Install phpGrid or phpGrid Lite, set up conf.php, and write a first grid.', mimeType: 'text/markdown',
  }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: installGuide(data) }] }));

  server.registerResource('api', 'phpgrid://api', {
    title: 'phpGrid API index', description: 'Every C_DataGrid method with its signature and editions, one line each.', mimeType: 'text/markdown',
  }, async (uri) => ({
    contents: [{
      uri: uri.href, mimeType: 'text/markdown',
      text: `# C_DataGrid methods (phpGrid ${data.version})\n\n`
        + data.methods.map((m) => `- \`${m.signature}\` — ${describeEditions(data, methodAvailability(data, m.name).editions)}`).join('\n'),
    }],
  }));

  server.registerPrompt('crud-page', {
    title: 'Admin page for a table',
    description: 'Build a phpGrid admin page for a database table, with dropdowns for its lookup tables.',
    argsSchema: { table: z.string().describe('Table name'), edition: z.string().optional().describe(editionHelp) },
  }, ({ table, edition: ed }) => ({
    messages: [{
      role: 'user',
      content: {
        type: 'text',
        text: `Build a phpGrid page to view, search and edit the "${table}" table${ed ? ` for the phpGrid ${ed} edition` : ''}.
1. Find the table's columns, primary key and foreign keys in this project (SQL dump, migrations, models or existing queries). Ask me if you can't find them.
2. Call generate_grid with: friendly column titles, the primary key read-only, a lookup dropdown for each foreign key (showing a name column of the other table), and FORM editing.
3. Call check_code on the result${ed ? ` with edition "${ed}"` : ''} and fix anything it reports.
4. Save it as a .php page next to the project's other pages and tell me which features were left out for the edition, if any.`,
      },
    }],
  }));
}
