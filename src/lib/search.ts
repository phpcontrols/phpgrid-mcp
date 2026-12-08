// Keyword search over the phpGrid methods and examples.
// A match in aliases.json (developer words → methods) or in the method name ranks above
// a match in descriptions, parameters or example titles.
import type { ApiMethod, Data, DocExampleLink, EditionId, Example } from './data.js';
import { methodAvailability } from './editions.js';

export interface MethodHit { name: string; score: number; method: ApiMethod; inEdition: boolean | null }
export interface ExampleHit { score: number; example?: Example; link?: DocExampleLink }
export interface SearchResult { methods: MethodHit[]; examples: ExampleHit[] }

const STOP = new Set('a an and are as at be by can do for from how i in is it make my of on or set the this to use using want way with you your grid phpgrid column columns'.split(' '));

export const tokens = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[^a-z0-9$]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map((t) => (t.length > 4 && t.endsWith('s') ? t.slice(0, -1) : t));

const containsPhrase = (query: string, phrase: string): boolean =>
  new RegExp(`(^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}([^a-z0-9]|$)`).test(query);

function countIn(text: string, words: string[]): number {
  const have = new Set(tokens(text));
  return words.filter((w) => have.has(w)).length;
}

export function search(data: Data, query: string, edition?: EditionId, limit = 6): SearchResult {
  const q = query.toLowerCase().trim();
  const words = [...new Set(tokens(q))];
  const scores = new Map<string, number>();
  const add = (name: string, points: number) => {
    const key = name.toLowerCase();
    if (data.byName.has(key)) scores.set(key, (scores.get(key) ?? 0) + points);
  };

  // 1. developer words, longest phrase first so "chained dropdown" beats "dropdown"
  for (const alias of data.aliases) {
    const hit = alias.phrases.filter((p) => containsPhrase(q, p)).sort((a, b) => b.length - a.length)[0];
    if (hit) alias.methods.forEach((m, i) => add(m, 100 + hit.length * 4 - i * 10));
  }

  // 2. method names and docs text
  for (const method of data.methods) {
    const name = method.name.toLowerCase();
    if (q.includes(name)) add(name, 300);
    const nameWords = tokens(method.name.replace(/_/g, ' '));
    add(name, words.filter((w) => nameWords.includes(w)).length * 25);
    const doc = data.docs.methods[method.name];
    add(name, countIn(doc?.description ?? '', words) * 8);
    add(name, countIn(`${doc?.label ?? ''} ${method.comment}`, words) * 5);
    add(name, countIn(doc?.parameters ?? '', words) * 2);
  }

  const methods = [...scores.entries()]
    .filter(([, score]) => score > 0)
    .map(([key, score]) => {
      const method = data.byName.get(key)!;
      const editions = methodAvailability(data, method.name).editions;
      const inEdition = edition ? (editions === null ? null : editions.includes(edition)) : null;
      return { name: method.name, score: inEdition === false ? score * 0.6 : score, method, inEdition };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  // 3. examples: their titles, and whether they call the methods found above
  const best = methods[0]?.name;
  const top = new Set(methods.slice(0, 3).map((m) => m.name));
  const examples: ExampleHit[] = [
    ...data.examples.map((example) => ({
      example,
      score: countIn(example.title, words) * 10
        + (best && example.calls.includes(best) ? 12 : 0)
        + example.calls.filter((c) => top.has(c)).length * 6
        - (example.lite ? 0 : 2), // prefer demos every edition can run
    })),
    ...data.docs.examples.map((link) => ({ link, score: countIn(link.title, words) * 10 + 2 })),
  ]
    .filter((e) => e.score >= 10)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  return { methods, examples };
}
