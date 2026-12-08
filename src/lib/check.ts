// Checks PHP code that uses phpGrid against the real API and an edition.
import type { Data, EditionId } from './data.js';
import { callAvailability, describeEditions } from './editions.js';
import { findCalls, type Call } from './php-calls.js';

export interface Issue {
  code: 'unknown-method' | 'too-few-args' | 'too-many-args' | 'edition' | 'bad-value' | 'edit-needs-key' | 'no-display' | 'no-conf' | 'no-namespace';
  severity: 'error' | 'warning';
  line: number | null;
  message: string;
}

// Option values the docs list; anything else is ignored or breaks the grid.
const VALUES: Record<string, { arg: number; values: string[] }> = {
  set_col_edittype: { arg: 1, values: ['text', 'textarea', 'select', 'checkbox', 'password', 'button', 'autocomplete'] },
  enable_edit: { arg: 0, values: ['FORM', 'INLINE', 'CELL'] },
  enable_export: { arg: 0, values: ['EXCEL', 'PDF', 'CSV', 'HTML'] },
};

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

export function suggest(data: Data, name: string): string[] {
  const n = name.toLowerCase();
  return data.methods
    .map((m) => ({ name: m.name, d: distance(n, m.name.toLowerCase()) }))
    .filter((m) => m.d <= Math.max(2, Math.floor(n.length / 4)))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((m) => m.name);
}

// Calls made on C_DataGrid objects: on a variable assigned `new C_DataGrid`, or chained after one.
function gridCalls(calls: Call[]): Call[] {
  const grids = new Set(calls.filter((c) => c.name === '__construct' && c.target).map((c) => c.target!));
  const out: Call[] = [];
  let lastWasGrid = false;
  for (const call of calls) {
    const isGrid: boolean = call.name === '__construct' || (call.target !== null && grids.has(call.target)) || (call.target === '(chain)' && lastWasGrid);
    if (isGrid) out.push(call);
    lastWasGrid = isGrid;
  }
  return out;
}

export function checkCode(data: Data, code: string, edition?: EditionId): Issue[] {
  const issues: Issue[] = [];
  const all = findCalls(code);
  const calls = gridCalls(all);

  for (const call of calls) {
    const method = data.byName.get(call.name.toLowerCase());
    if (!method) {
      const doc = data.docs.methods[call.name];
      const hint = suggest(data, call.name);
      issues.push({
        code: 'unknown-method',
        severity: 'error',
        line: call.line,
        message: doc
          ? `${call.name}() is documented on phpgrid.com but is not in phpGrid ${data.version}; remove it.`
          : `C_DataGrid has no method ${call.name}()${hint.length ? `. Did you mean ${hint.map((h) => `${h}()`).join(' or ')}?` : '.'}`,
      });
      continue;
    }

    if (call.args.length < method.required) {
      issues.push({ code: 'too-few-args', severity: 'error', line: call.line,
        message: `${method.name}() needs at least ${method.required} argument(s), got ${call.args.length}: ${method.signature}` });
    } else if (call.args.length > method.params.length) {
      issues.push({ code: 'too-many-args', severity: 'error', line: call.line,
        message: `${method.name}() takes at most ${method.params.length} argument(s), got ${call.args.length}: ${method.signature}` });
    }

    const rule = VALUES[method.name];
    const arg = rule && call.args[rule.arg];
    if (arg?.kind === 'string' && !rule.values.some((v) => v.toLowerCase() === arg.value!.toLowerCase())) {
      issues.push({ code: 'bad-value', severity: 'error', line: call.line,
        message: `${method.name}(): "${arg.value}" is not a valid value. Use one of: ${rule.values.join(', ')}.` });
    }
    const perms = method.name === 'enable_edit' ? call.args[1] : undefined;
    if (perms?.kind === 'string' && !/^[CRUD]+$/i.test(perms.value!)) {
      issues.push({ code: 'bad-value', severity: 'error', line: call.line,
        message: `enable_edit(): permissions "${perms.value}" must use only the letters C, R, U and D (for example "CRUD" or "RU").` });
    }

    if (edition) {
      const available = callAvailability(data, call);
      const allowed = available.editions === null ? edition !== 'lite' : available.editions.includes(edition);
      if (!allowed || (available.editions === null && edition !== 'lite')) {
        const what = available.features.map((f) => f.label).join(', ') || `${method.name}()`;
        const notes = available.features.map((f) => f.note).filter(Boolean).join(' ');
        issues.push({
          code: 'edition',
          severity: allowed ? 'warning' : 'error',
          line: call.line,
          message: allowed
            ? `${what} is a paid feature the pricing table doesn't list; check that your ${edition} edition includes it.`
            : `${what} needs ${describeEditions(data, available.editions)}; not available in ${edition}.${notes ? ` ${notes}` : ''}`,
        });
      }
    }
  }

  const ctors = calls.filter((c) => c.name === '__construct');
  if (calls.some((c) => c.name === 'enable_edit') && ctors.some((c) => c.args.length < 3)) {
    issues.push({ code: 'edit-needs-key', severity: 'error', line: ctors[0].line,
      message: 'Editing needs the primary key and table name: new C_DataGrid("SELECT ...", "id_column", "table_name").' });
  }
  if (ctors.length) {
    const shown = new Set(calls.filter((c) => c.name === 'display' || c.name === 'get_display').map((c) => c.target));
    // a detail grid or subgrid is shown by its master grid
    for (const c of calls.filter((c) => c.name === 'set_masterdetail' || c.name === 'set_subgrid')) {
      const child = c.args[0]?.raw.match(/^\$([A-Za-z_]\w*)$/)?.[1];
      if (child) shown.add(child);
    }
    for (const ctor of ctors) {
      if (ctor.target && !shown.has(ctor.target) && !shown.has('(chain)')) {
        issues.push({ code: 'no-display', severity: 'warning', line: ctor.line,
          message: `$${ctor.target} is never shown: call $${ctor.target}->display() (or get_display() to return the HTML).` });
      }
    }
    if (!/conf\.php/.test(code)) {
      issues.push({ code: 'no-conf', severity: 'warning', line: null,
        message: 'phpGrid is loaded through its conf.php: add require_once("phpGrid/conf.php") (or the path to your phpGrid folder).' });
    }
    if (!/use\s+phpCtrl\\C_DataGrid\s*;|new\s+\\?phpCtrl\\C_DataGrid/.test(code)) {
      issues.push({ code: 'no-namespace', severity: 'warning', line: null,
        message: 'C_DataGrid is in the phpCtrl namespace: add `use phpCtrl\\C_DataGrid;` at the top.' });
    }
  }
  return issues;
}
