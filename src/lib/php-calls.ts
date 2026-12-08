// Finds `->method(...)` and `new C_DataGrid(...)` calls in PHP code, with their arguments.
// A small scanner, not a PHP parser: it skips strings and comments and balances brackets,
// which is enough to read phpGrid setup code.

export interface Arg {
  raw: string;
  kind: 'string' | 'array' | 'expr';
  value?: string; // the text of a string literal
}
export interface Call {
  name: string; // "__construct" for new C_DataGrid(...)
  args: Arg[];
  line: number;
  // the variable the method is called on ("dg" for $dg->x()), "(chain)" for $dg->a()->x(),
  // or for a constructor the variable it is assigned to; null when unknown
  target: string | null;
}

const CTOR = /new\s+(?:\\?phpCtrl\\)?C_DataGrid\s*\(/y;
const METHOD = /->\s*([A-Za-z_][A-Za-z0-9_]*)\s*\(/y;

// Index just past the string, comment or heredoc starting at i, or -1 if none starts there.
function skip(code: string, i: number): number {
  const c = code[i];
  if (c === '"' || c === "'" || c === '`') {
    let j = i + 1;
    while (j < code.length && code[j] !== c) j += code[j] === '\\' ? 2 : 1;
    return j + 1;
  }
  if (c === '#' || (c === '/' && code[i + 1] === '/')) {
    const end = code.indexOf('\n', i);
    return end === -1 ? code.length : end;
  }
  if (c === '/' && code[i + 1] === '*') {
    const end = code.indexOf('*/', i + 2);
    return end === -1 ? code.length : end + 2;
  }
  const heredoc = /<<<\s*['"]?([A-Za-z_]\w*)['"]?\r?\n/y;
  heredoc.lastIndex = i;
  const m = heredoc.exec(code);
  if (m) {
    const end = new RegExp(`\\n\\s*${m[1]}\\b`, 'g');
    end.lastIndex = heredoc.lastIndex;
    const e = end.exec(code);
    return e ? e.index + e[0].length : code.length;
  }
  return -1;
}

function classify(raw: string): Arg {
  const s = raw.match(/^'((?:[^'\\]|\\.)*)'$/s) ?? raw.match(/^"((?:[^"\\]|\\.)*)"$/s);
  if (s) return { raw, kind: 'string', value: s[1].replace(/\\(['"\\])/g, '$1') };
  if (/^(array\s*\(|\[)/i.test(raw)) return { raw, kind: 'array' };
  return { raw, kind: 'expr' };
}

// Reads the arguments of a call whose "(" is at open.
function readArgs(code: string, open: number): Arg[] {
  const args: Arg[] = [];
  let depth = 0;
  let start = open + 1;
  let i = open;
  while (i < code.length) {
    const skipped = skip(code, i);
    if (skipped !== -1) {
      i = skipped;
      continue;
    }
    const c = code[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth === 0) {
        const last = code.slice(start, i).trim();
        if (last || args.length) args.push(classify(last));
        return args;
      }
    } else if (c === ',' && depth === 1) {
      args.push(classify(code.slice(start, i).trim()));
      start = i + 1;
    }
    i++;
  }
  return args;
}

export function findCalls(code: string): Call[] {
  const calls: Call[] = [];
  let line = 1;
  let i = 0;
  while (i < code.length) {
    const skipped = skip(code, i);
    if (skipped !== -1) {
      line += (code.slice(i, skipped).match(/\n/g) ?? []).length;
      i = skipped;
      continue;
    }
    CTOR.lastIndex = i;
    METHOD.lastIndex = i;
    const ctor = CTOR.exec(code);
    const method = ctor ? null : METHOD.exec(code);
    const match = ctor ?? method;
    if (match) {
      const open = i + match[0].length - 1;
      const before = code.slice(Math.max(0, i - 80), i);
      const target = ctor
        ? before.match(/\$([A-Za-z_]\w*)\s*=\s*$/)?.[1] ?? null
        : /\)\s*$/.test(before) ? '(chain)' : before.match(/\$([A-Za-z_]\w*)\s*$/)?.[1] ?? null;
      calls.push({ name: ctor ? '__construct' : method![1], args: readArgs(code, open), line, target });
      // continue scanning inside the arguments too, for chained or nested calls
      line += (code.slice(i, open).match(/\n/g) ?? []).length;
      i = open + 1;
      continue;
    }
    if (code[i] === '\n') line++;
    i++;
  }
  return calls;
}
