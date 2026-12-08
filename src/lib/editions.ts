// Which phpGrid editions allow a method, or a specific call of it.
import type { Call } from './php-calls.js';
import { EDITION_ORDER, type Data, type EditionId, type Feature, type FeatureMatch } from './data.js';

export interface Availability {
  editions: EditionId[] | null; // null: paid, but the pricing table doesn't say which edition
  features: Feature[];
}

const PAID: EditionId[] = EDITION_ORDER.filter((e) => e !== 'lite');

function matchesCall(match: FeatureMatch, call: Call): boolean {
  if (match.method.toLowerCase() !== call.name.toLowerCase()) return false;
  if (match.arg === undefined) return true;
  const arg = call.args[match.arg];
  if (!arg) return false;
  if (match.kind === 'present') return arg.raw !== '' && !/^(array\(\s*\)|\[\s*\]|null)$/i.test(arg.raw);
  // only a literal array: `new C_DataGrid($sql, ...)` is usually a SQL string in a variable
  if (match.kind === 'array') return arg.kind === 'array';
  return arg.kind === 'string' && (match.values ?? []).some((v) => v.toLowerCase() === arg.value!.toLowerCase());
}

const intersect = (a: EditionId[], b: EditionId[]) => a.filter((e) => b.includes(e));

// Editions that have the method at all (before looking at its arguments).
export function methodAvailability(data: Data, name: string): Availability {
  const method = data.byName.get(name.toLowerCase());
  const features = data.editions.features.filter((f) => f.match.some((m) => m.method.toLowerCase() === name.toLowerCase() && m.arg === undefined));
  if (features.length) {
    return { editions: features.reduce<EditionId[]>((acc, f) => intersect(acc, f.editions), [...EDITION_ORDER]), features };
  }
  if (method && !method.lite) return { editions: null, features: [] };
  return { editions: [...EDITION_ORDER], features: [] };
}

// Editions that allow this exact call, and the features it uses.
export function callAvailability(data: Data, call: Call): Availability {
  const base = methodAvailability(data, call.name);
  const argFeatures = data.editions.features.filter((f) => f.match.some((m) => m.arg !== undefined && matchesCall(m, call)));
  if (!argFeatures.length) return base;
  const fromArgs = argFeatures.reduce<EditionId[]>((acc, f) => intersect(acc, f.editions), [...EDITION_ORDER]);
  return {
    editions: base.editions ? intersect(base.editions, fromArgs) : null,
    features: [...base.features, ...argFeatures],
  };
}

export function editionName(data: Data, id: EditionId): string {
  return data.editions.editions.find((e) => e.id === id)?.name ?? id;
}

// "Professional and up", "Lite, Premium and Ultimate", "paid editions" ...
export function describeEditions(data: Data, editions: EditionId[] | null): string {
  if (editions === null) return 'paid editions (not on the pricing table)';
  if (editions.length === EDITION_ORDER.length) return 'all editions, including Lite';
  if (editions.length === 0) return 'no edition';
  const first = EDITION_ORDER.indexOf(editions[0]);
  const contiguousToTop = editions.every((e, i) => EDITION_ORDER.indexOf(e) === first + i) && editions.at(-1) === 'ultimate';
  if (contiguousToTop && editions.length > 1) return `${editionName(data, editions[0])} and up`;
  const names = editions.map((e) => editionName(data, e));
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export function isPaidOnly(editions: EditionId[] | null): boolean {
  return editions === null || !editions.includes('lite');
}

export { PAID };
