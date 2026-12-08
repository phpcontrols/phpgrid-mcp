import { describe, expect, it } from 'vitest';
import { findCalls } from '../src/lib/php-calls.js';

describe('findCalls', () => {
  it('finds method calls with their arguments', () => {
    const calls = findCalls(`<?php
$dg = new C_DataGrid("SELECT * FROM orders", "orderNumber", "orders");
$dg -> set_col_edittype("customerNumber", "select", "SELECT a, b FROM c");
$dg->enable_export('PDF');
$dg->display();`);

    expect(calls.map((c) => c.name)).toEqual(['__construct', 'set_col_edittype', 'enable_export', 'display']);
    expect(calls[1].args).toEqual([
      { raw: '"customerNumber"', kind: 'string', value: 'customerNumber' },
      { raw: '"select"', kind: 'string', value: 'select' },
      { raw: '"SELECT a, b FROM c"', kind: 'string', value: 'SELECT a, b FROM c' },
    ]);
    expect(calls[2].args[0].value).toBe('PDF');
    expect(calls[3].args).toEqual([]);
    expect(calls[1].line).toBe(3);
  });

  it('keeps nested parentheses, arrays and commas inside strings in one argument', () => {
    const [call] = findCalls(`$dg->set_col_property("a", array("formatter" => "fn(x, y)", "w" => max(1, 2)));`);

    expect(call.args).toHaveLength(2);
    expect(call.args[1].kind).toBe('array');
  });

  it('recognises short arrays, variables and the namespaced constructor', () => {
    const [ctor] = findCalls(`$g = new \\phpCtrl\\C_DataGrid($rows, ['a', 'b'], 'orders', $conn);`);

    expect(ctor.name).toBe('__construct');
    expect(ctor.args.map((a) => a.kind)).toEqual(['expr', 'array', 'string', 'expr']);
  });

  it('ignores calls inside comments and strings', () => {
    const calls = findCalls(`// $dg->set_masterdetail($x);
/* $dg->set_subgrid($y); */
echo "$dg->enable_edit()";
$dg->display();`);

    expect(calls.map((c) => c.name)).toEqual(['display']);
  });

  it('does not treat other classes as C_DataGrid', () => {
    expect(findCalls(`$db = new C_DataBase("h", "u", "p", "d");`).map((c) => c.name)).toEqual([]);
  });
});

describe('findCalls targets', () => {
  it('records the variable a call is made on, and what a grid is assigned to', () => {
    const calls = findCalls(`$dg = new C_DataGrid("x");
$dg->set_caption("a")->set_pagesize(5);
$db->db_query("y");`);

    expect(calls.map((c) => [c.name, c.target])).toEqual([
      ['__construct', 'dg'], ['set_caption', 'dg'], ['set_pagesize', '(chain)'], ['db_query', 'db'],
    ]);
  });
});
