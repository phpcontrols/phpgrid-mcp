import { describe, expect, it } from 'vitest';
import { loadData } from '../src/lib/data.js';
import { search } from '../src/lib/search.js';

// Real developer questions and the method that must come back in the top 3.
const QUESTIONS: Array<[string, string]> = [
  ['dropdown', 'set_col_edittype'],
  ['customer dropdown from a lookup table', 'set_col_edittype'],
  ['make a column a checkbox', 'set_col_edittype'],
  ['chained dropdown', 'set_nested_dropdown'],
  ['pdf export', 'enable_export'],
  ['download to excel', 'enable_export'],
  ['master detail', 'set_masterdetail'],
  ['hide column', 'set_col_hidden'],
  ['read only column', 'set_col_readonly'],
  ['make the grid editable', 'enable_edit'],
  ['inline edit', 'enable_edit'],
  ['date picker', 'set_col_date'],
  ['format price as currency', 'set_col_currency'],
  ['rows per page', 'set_pagesize'],
  ['default sort order', 'set_sortname'],
  ['filter rows with a where clause', 'set_query_filter'],
  ['group rows with totals', 'set_group_properties'],
  ['highlight cells conditionally', 'set_conditional_format'],
  ['file upload', 'set_col_fileupload'],
  ['change theme', 'set_theme'],
  ['set_col_title', 'set_col_title'],
  ['subgrid', 'set_subgrid'],
  ['search toolbar', 'enable_search'],
  ['click event on a row', 'add_event'],
];

describe('search: developer questions', () => {
  const data = loadData();

  it.each(QUESTIONS)('"%s" finds %s', (query, expected) => {
    const top = search(data, query).methods.slice(0, 3).map((m) => m.name);
    expect(top).toContain(expected);
  });

  it('puts the single-column dropdown ahead of the chained one for "dropdown"', () => {
    const names = search(data, 'dropdown').methods.map((m) => m.name);
    expect(names.indexOf('set_col_edittype')).toBeLessThan(Math.max(names.indexOf('set_nested_dropdown'), 0) || 99);
  });

  it('also returns examples', () => {
    expect(search(data, 'master detail').examples.length).toBeGreaterThan(0);
  });

  it('labels methods the chosen edition lacks', () => {
    const md = search(data, 'master detail', 'basic').methods.find((m) => m.name === 'set_masterdetail');
    expect(md?.inEdition).toBe(false);
  });
});
