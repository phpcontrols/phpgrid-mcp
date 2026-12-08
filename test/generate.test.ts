import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkCode } from '../src/lib/check.js';
import { loadData } from '../src/lib/data.js';
import { generateGrid, type GridSpec } from '../src/lib/generate.js';

const data = loadData();

const ORDERS: GridSpec = {
  table: 'orders',
  primaryKey: 'orderNumber',
  columns: [
    { name: 'orderNumber', title: 'Order #', readonly: true },
    { name: 'orderDate', type: 'date' },
    { name: 'status', required: true },
    { name: 'customerNumber', title: 'Customer', lookup: { table: 'customers', key: 'customerNumber', label: 'customerName' } },
    { name: 'comments', hidden: true },
  ],
  edit: { mode: 'FORM' },
  search: 'toolbar',
  export: 'EXCEL',
};

const phpLint = (code: string): string => {
  const file = join(mkdtempSync(join(tmpdir(), 'phpgrid-mcp-')), 'page.php');
  writeFileSync(file, code);
  return execFileSync('php', ['-l', file], { encoding: 'utf8' });
};

describe('generateGrid', () => {
  it('builds a page with a lookup dropdown that passes check_code and php -l', () => {
    const { code, warnings } = generateGrid(data, { ...ORDERS, edition: 'basic' });

    expect(code).toContain('$dg = new C_DataGrid("SELECT * FROM orders", "orderNumber", "orders");');
    expect(code).toContain('$dg->set_col_edittype("customerNumber", "select", "SELECT customerNumber, customerName FROM customers");');
    expect(code).toContain('$dg->set_col_title("orderNumber", "Order #");');
    expect(code).toContain('$dg->set_col_readonly("orderNumber");');
    expect(code).toContain('$dg->set_col_hidden("comments");');
    expect(code).toContain('$dg->enable_edit("FORM", "CRUD");');
    expect(code).toContain('$dg->display();');
    expect(warnings).toEqual([]);
    expect(checkCode(data, code, 'basic')).toEqual([]);
    expect(phpLint(code)).toMatch(/No syntax errors/);
  });

  it('leaves out features the edition lacks and says so', () => {
    const { code, warnings } = generateGrid(data, {
      ...ORDERS, edition: 'basic', export: 'PDF',
      masterDetail: { table: 'orderdetails', primaryKey: 'orderNumber', foreignKey: 'orderNumber' },
    });

    expect(code).not.toContain('set_masterdetail');
    expect(code).not.toContain('enable_export("PDF")');
    expect(warnings.join('\n')).toMatch(/Master\/detail needs Professional and up/);
    expect(warnings.join('\n')).toMatch(/PDF & CSV export needs Professional and up/);
    expect(checkCode(data, code, 'basic')).toEqual([]);
  });

  it('adds a detail grid in Professional', () => {
    const { code } = generateGrid(data, {
      ...ORDERS, edition: 'professional',
      masterDetail: { table: 'orderdetails', primaryKey: 'orderNumber', foreignKey: 'orderNumber' },
    });

    expect(code).toContain('$detail = new C_DataGrid("SELECT * FROM orderdetails", "orderNumber", "orderdetails");');
    expect(code).toContain('$dg->set_masterdetail($detail, "orderNumber");');
    expect(checkCode(data, code, 'professional')).toEqual([]);
  });

  it('does not save edits in Lite, but keeps the rest', () => {
    const { code, warnings } = generateGrid(data, { ...ORDERS, edition: 'lite' });

    expect(code).not.toContain('enable_edit');
    expect(code).toContain('set_col_edittype');
    expect(warnings.join('\n')).toMatch(/Saving edits/);
  });

  it('rejects names that are not plain identifiers', () => {
    expect(() => generateGrid(data, { ...ORDERS, table: 'orders; DROP TABLE x' })).toThrow(/table/);
    expect(() => generateGrid(data, { ...ORDERS, columns: [{ name: 'a"b' }] })).toThrow(/column/);
  });

  it('escapes titles for PHP', () => {
    const { code } = generateGrid(data, { ...ORDERS, columns: [{ name: 'status', title: 'Say "hi" $x' }] });
    expect(code).toContain('$dg->set_col_title("status", "Say \\"hi\\" \\$x");');
    expect(phpLint(code)).toMatch(/No syntax errors/);
  });
});
