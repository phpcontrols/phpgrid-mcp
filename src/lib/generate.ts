// Builds a working phpGrid page from a table description.
// Every feature is checked against the edition first; what the edition lacks is left out
// and reported, so the page always runs on the edition it was made for.
import type { Data, EditionId } from './data.js';
import { callAvailability, describeEditions } from './editions.js';
import type { Arg, Call } from './php-calls.js';

export interface LookupSpec { table: string; key: string; label: string }
export interface ColumnSpec {
  name: string;
  title?: string;
  type?: 'text' | 'number' | 'date' | 'datetime' | 'time' | 'currency' | 'boolean' | 'email' | 'image' | 'link';
  hidden?: boolean;
  readonly?: boolean;
  required?: boolean;
  lookup?: LookupSpec;
}
export interface ChildSpec { table: string; primaryKey: string; foreignKey: string; masterKey?: string }
export interface GridSpec {
  table: string;
  primaryKey: string;
  columns?: ColumnSpec[];
  edit?: { mode: 'FORM' | 'INLINE' | 'CELL'; permissions?: string } | null;
  search?: 'toolbar' | 'advanced' | 'global' | 'none';
  export?: 'EXCEL' | 'PDF' | 'CSV' | 'HTML' | null;
  pageSize?: number;
  caption?: string;
  theme?: string;
  where?: string;
  masterDetail?: ChildSpec;
  subgrid?: ChildSpec;
  edition?: EditionId;
  confPath?: string;
}
export interface Generated { code: string; warnings: string[] }

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/;

function ident(value: string, what: string): string {
  if (!IDENT.test(value)) throw new Error(`${what} "${value}" must be a plain name (letters, digits, _ and an optional schema.)`);
  return value;
}

const php = (value: string): string => `"${value.replace(/[\\"$]/g, (c) => `\\${c}`)}"`;

export function generateGrid(data: Data, spec: GridSpec): Generated {
  const table = ident(spec.table, 'table');
  const key = ident(spec.primaryKey, 'primary key');
  const lines: string[] = [];
  const warnings: string[] = [];

  // Adds `$target->method(args)` unless the edition lacks it.
  const call = (target: string, method: string, args: string[], argMeta: Arg[] = []): boolean => {
    if (spec.edition) {
      const probe: Call = { name: method, args: argMeta.length ? argMeta : args.map((raw) => ({ raw, kind: 'expr' as const })), line: 0, target };
      const available = callAvailability(data, probe);
      const ok = available.editions === null ? spec.edition !== 'lite' : available.editions.includes(spec.edition);
      if (!ok) {
        const label = available.features.map((f) => f.label).join(', ') || `${method}()`;
        const note = available.features.map((f) => f.note).filter(Boolean).join(' ');
        warnings.push(`Left out ${method}(): ${label} needs ${describeEditions(data, available.editions)}.${note ? ` ${note}` : ''}`);
        return false;
      }
    }
    lines.push(`$${target}->${method}(${args.join(', ')});`);
    return true;
  };
  const str = (value: string): Arg => ({ raw: php(value), kind: 'string', value });

  const columns = (spec.columns ?? []).map((c) => ({ ...c, name: ident(c.name, 'column') }));
  const where = spec.where?.trim();
  lines.push(`$dg = new C_DataGrid(${php(`SELECT * FROM ${table}`)}, ${php(key)}, ${php(table)});`);
  if (spec.caption) call('dg', 'set_caption', [php(spec.caption)]);
  if (where) call('dg', 'set_query_filter', [php(where)]);

  for (const col of columns) {
    const name = php(col.name);
    if (col.title) call('dg', 'set_col_title', [name, php(col.title)]);
    if (col.hidden) call('dg', 'set_col_hidden', [name]);
    if (col.readonly) call('dg', 'set_col_readonly', [name]);
    if (col.required) call('dg', 'set_col_required', [name]);
    if (col.lookup) {
      const sql = `SELECT ${ident(col.lookup.key, 'lookup key')}, ${ident(col.lookup.label, 'lookup label')} FROM ${ident(col.lookup.table, 'lookup table')}`;
      call('dg', 'set_col_edittype', [name, php('select'), php(sql)]);
    }
    switch (col.type) {
      case 'boolean': call('dg', 'set_col_edittype', [name, php('checkbox'), php('1:0')]); break;
      case 'date': call('dg', 'set_col_date', [name]); break;
      case 'datetime': call('dg', 'set_col_datetime', [name]); break;
      case 'time': call('dg', 'set_col_time', [name]); break;
      case 'currency': call('dg', 'set_col_currency', [name]); break;
      case 'email': call('dg', 'set_col_format', [name, php('email')]); break;
      case 'image': call('dg', 'set_col_img', [name]); break;
      case 'link': call('dg', 'set_col_link', [name]); break;
    }
  }

  if (spec.edit) {
    const perms = (spec.edit.permissions ?? 'CRUD').toUpperCase();
    if (!/^[CRUD]+$/.test(perms)) throw new Error(`edit permissions "${spec.edit.permissions}" may only use C, R, U and D`);
    call('dg', 'enable_edit', [php(spec.edit.mode), php(perms)], [str(spec.edit.mode), str(perms)]);
  }
  if (spec.search === 'toolbar') call('dg', 'enable_search', ['true']);
  if (spec.search === 'advanced') call('dg', 'enable_advanced_search', ['true']);
  if (spec.search === 'global') call('dg', 'enable_global_search', ['true']);
  if (spec.export) call('dg', 'enable_export', [php(spec.export)], [str(spec.export)]);
  if (spec.pageSize) call('dg', 'set_pagesize', [String(Math.max(1, Math.floor(spec.pageSize)))]);
  if (spec.theme) call('dg', 'set_theme', [php(ident(spec.theme.replace(/-/g, '_'), 'theme').replace(/_/g, '-'))], [str(spec.theme)]);
  call('dg', 'enable_autowidth', ['true']);

  const child = (kind: 'masterDetail' | 'subgrid', variable: string, method: 'set_masterdetail' | 'set_subgrid') => {
    const c = spec[kind];
    if (!c) return;
    const childTable = ident(c.table, `${kind} table`);
    const before = lines.length;
    lines.push('', `$${variable} = new C_DataGrid(${php(`SELECT * FROM ${childTable}`)}, ${php(ident(c.primaryKey, `${kind} primary key`))}, ${php(childTable)});`);
    if (spec.edit && method === 'set_masterdetail') call(variable, 'enable_edit', [php(spec.edit.mode)], [str(spec.edit.mode)]);
    const args = [`$${variable}`, php(ident(c.foreignKey, `${kind} foreign key`))];
    if (c.masterKey) args.push(php(ident(c.masterKey, `${kind} master key`)));
    if (!call('dg', method, args)) lines.splice(before); // drop the unused child grid too
  };
  child('masterDetail', 'detail', 'set_masterdetail');
  child('subgrid', 'sub', 'set_subgrid');

  lines.push('', '$dg->display();');

  const conf = spec.confPath ?? (spec.edition === 'lite' ? 'phpGrid_Lite/conf.php' : 'phpGrid/conf.php');
  const title = spec.caption ?? table;
  const code = `<?php
use phpCtrl\\C_DataGrid;

require_once(${php(conf)});
?>
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${title.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`)}</title>
</head>
<body>
<?php
${lines.join('\n')}
?>
</body>
</html>
`;
  return { code, warnings };
}
