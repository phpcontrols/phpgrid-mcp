import { describe, expect, it } from 'vitest';
import { checkCode } from '../src/lib/check.js';
import { loadData } from '../src/lib/data.js';

const data = loadData();
const page = (body: string) => `<?php
use phpCtrl\\C_DataGrid;
require_once("phpGrid/conf.php");
$dg = new C_DataGrid("SELECT * FROM orders", "orderNumber", "orders");
${body}
$dg->display();`;

const codes = (code: string, edition?: Parameters<typeof checkCode>[2]) => checkCode(data, code, edition).map((i) => i.code);

describe('checkCode', () => {
  it('passes a correct page', () => {
    expect(checkCode(data, page('$dg->set_col_edittype("customerNumber", "select", "SELECT customerNumber, customerName FROM customers");\n$dg->enable_edit("FORM");'), 'basic')).toEqual([]);
  });

  it('flags unknown methods with a suggestion', () => {
    const [issue] = checkCode(data, page('$dg->set_col_edit_type("a", "select");'));
    expect(issue.code).toBe('unknown-method');
    expect(issue.message).toContain('set_col_edittype');
  });

  it('says when a documented method no longer exists', () => {
    expect(checkCode(data, page('$dg->enable_debug(true);'))[0].message).toMatch(/not in phpGrid 7\.7/);
  });

  it('does not check methods of other objects', () => {
    expect(codes(page('$db->db_query("x");'))).toEqual([]);
  });

  it('flags too many and too few arguments', () => {
    expect(codes(page('$dg->set_col_hidden();'))).toContain('too-few-args');
    expect(codes(page('$dg->set_caption("a", "b", "c", "d");'))).toContain('too-many-args');
  });

  it('checks the edition, including argument-level features', () => {
    expect(codes(page('$dg->set_masterdetail($sdg, "orderNumber");'), 'basic')).toContain('edition');
    expect(codes(page('$dg->set_masterdetail($sdg, "orderNumber");'), 'professional')).not.toContain('edition');
    expect(codes(page('$dg->enable_export("PDF");'), 'basic')).toContain('edition');
    expect(codes(page('$dg->enable_export("EXCEL");'), 'basic')).not.toContain('edition');
    expect(codes(page('$dg->enable_edit("FORM");'), 'lite')).toContain('edition');
  });

  it('checks known option values', () => {
    expect(codes(page('$dg->set_col_edittype("a", "dropdown");'))).toContain('bad-value');
    expect(codes(page('$dg->enable_edit("POPUP");'))).toContain('bad-value');
    expect(codes(page('$dg->enable_edit("FORM", "CRUDX");'))).toContain('bad-value');
  });

  it('warns about a grid that is never displayed, and a missing conf.php or namespace', () => {
    expect(codes('<?php $dg = new C_DataGrid("SELECT * FROM t", "id", "t");')).toEqual(
      expect.arrayContaining(['no-display', 'no-conf', 'no-namespace']),
    );
  });

  it('does not ask a detail grid or subgrid to be displayed on its own', () => {
    const code = page('$sub = new C_DataGrid("SELECT * FROM items", "id", "items");\n$dg->set_subgrid($sub, "orderNumber");');
    expect(codes(code)).not.toContain('no-display');
  });

  it('needs a key and table name for editing', () => {
    expect(codes('<?php use phpCtrl\\C_DataGrid; require_once("conf.php");\n$dg = new C_DataGrid("SELECT * FROM t");\n$dg->enable_edit();\n$dg->display();')).toContain('edit-needs-key');
  });
});
