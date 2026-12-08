import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';

const client = new Client({ name: 'test', version: '0' });

beforeAll(async () => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer().connect(serverSide);
  await client.connect(clientSide);
});
afterAll(() => client.close());

async function call(name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const res = (await client.callTool({ name, arguments: args })) as { content: Array<{ text: string }>; isError?: boolean };
  return { text: res.content.map((c) => c.text).join('\n'), isError: Boolean(res.isError) };
}

describe('phpgrid-mcp server', () => {
  test('lists the five tools, three resources and the crud-page prompt', async () => {
    const tools = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(tools).toEqual(['check_code', 'generate_grid', 'get_example', 'get_method', 'search_docs']);
    const resources = (await client.listResources()).resources.map((r) => r.uri);
    expect(resources).toEqual(expect.arrayContaining(['phpgrid://guide/editions', 'phpgrid://guide/install', 'phpgrid://api']));
    expect((await client.listPrompts()).prompts.map((p) => p.name)).toContain('crud-page');
  });

  test('search_docs finds set_col_edittype for "dropdown" and stamps the data date', async () => {
    const { text } = await call('search_docs', { query: 'dropdown' });
    expect(text).toMatch(/1\. \*\*set_col_edittype\(/);
    expect(text).toMatch(/phpGrid \d+\.\d+ · docs imported/);
  });

  test('get_method gives the edition and docs URL, and suggests a fix for a typo', async () => {
    expect((await call('get_method', { name: 'set_masterdetail' })).text).toContain('Professional and up');
    const typo = await call('get_method', { name: 'set_masterdetial' });
    expect(typo.text).toContain('set_masterdetail');
  });

  test('get_example returns runnable code by file name', async () => {
    const { text } = await call('get_example', { name: 'master_detail.php' });
    expect(text).toContain('new C_DataGrid(');
  });

  test('generate_grid writes a lookup dropdown and leaves out master/detail for Basic', async () => {
    const { text, isError } = await call('generate_grid', {
      table: 'orders', primaryKey: 'orderNumber', edition: 'basic',
      columns: [{ name: 'customerNumber', lookup: { table: 'customers', key: 'customerNumber', label: 'customerName' } }],
      masterDetail: { table: 'orderdetails', primaryKey: 'orderLineNumber', foreignKey: 'orderNumber' },
    });
    expect(isError).toBe(false);
    expect(text).toContain('$dg->set_col_edittype("customerNumber", "select", "SELECT customerNumber, customerName FROM customers");');
    expect(text).not.toContain('$dg->set_masterdetail(');
    expect(text).toMatch(/Left out set_masterdetail\(\)/);
  });

  test('generate_grid rejects an identifier that is not a column name', async () => {
    const { isError } = await call('generate_grid', { table: 'orders; DROP TABLE x', primaryKey: 'id' });
    expect(isError).toBe(true);
  });

  test('check_code reports a syntax error, a typo and an edition problem', async () => {
    const code = '<?php\nuse phpCtrl\\C_DataGrid;\nrequire_once("phpGrid/conf.php");\n$dg = new C_DataGrid("SELECT * FROM t","id","t");\n$dg->set_masterdetial($d, "x");\n$dg->enable_export("PDF");\n$dg->display();\n$x = ;\n';
    const { text } = await call('check_code', { code, edition: 'basic' });
    expect(text).toMatch(/PHP syntax|php is not installed/);
    expect(text).toContain('Did you mean set_masterdetail()');
    expect(text).toContain('PDF & CSV export needs Professional and up');
  });

  test('check_code passes clean code', async () => {
    const code = '<?php\nuse phpCtrl\\C_DataGrid;\nrequire_once("phpGrid/conf.php");\n$dg = new C_DataGrid("SELECT * FROM t","id","t");\n$dg->enable_edit("FORM");\n$dg->display();\n';
    expect((await call('check_code', { code, edition: 'professional' })).text).toContain('No problems found');
  });

  test('the editions guide resource lists every edition with its price', async () => {
    const res = await client.readResource({ uri: 'phpgrid://guide/editions' });
    const text = (res.contents[0] as { text: string }).text;
    for (const name of ['phpGrid Lite', 'Basic', 'Professional', 'Premium', 'Ultimate']) expect(text).toContain(name);
    expect(text).toContain('$695');
  });
});
