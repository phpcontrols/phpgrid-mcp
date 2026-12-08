// Loads the bundled data: api.json and examples.json (exported from the phpGrid source),
// docs.json (imported from phpgrid.com), editions.json and aliases.json (maintained here).
import { readFileSync } from 'node:fs';

export interface ApiParam { name: string; default: string | null }
export interface ApiMethod {
  name: string;
  signature: string;
  params: ApiParam[];
  required: number;
  comment: string;
  lite: boolean;
  line: number;
  examples: string[];
}
export interface Example { file: string; title: string; php: string; calls: string[]; lite: boolean }
export interface DocMethod {
  slug: string;
  label: string;
  url: string;
  paid: boolean;
  title: string;
  parameters: string;
  description: string;
  remark: string;
  examples: string[];
  markdown: string;
}
export interface DocGuide { slug: string; label: string; url: string; title: string; markdown: string }
export interface DocExampleLink { title: string; url: string; topic: string | null; paid: boolean }
export interface Docs {
  source: string;
  imported: string;
  methods: Record<string, DocMethod>;
  guides: DocGuide[];
  examples: DocExampleLink[];
}

export type EditionId = 'lite' | 'basic' | 'professional' | 'premium' | 'ultimate';
export interface Edition { id: EditionId; name: string; price: string; developers: string; domains: string; databases: string; themes: string }
export interface FeatureMatch { method: string; arg?: number; values?: string[]; kind?: 'array' | 'present' }
export interface Feature { id: string; label: string; editions: EditionId[]; match: FeatureMatch[]; note?: string }
export interface Editions { source: string; editions: Edition[]; features: Feature[]; unlisted_note: string }

export interface Data {
  version: string;
  methods: ApiMethod[];
  byName: Map<string, ApiMethod>;
  examples: Example[];
  docs: Docs;
  editions: Editions;
  aliases: Array<{ phrases: string[]; methods: string[] }>;
}

const read = <T>(file: string): T => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8')) as T;

let cached: Data | null = null;

export function loadData(): Data {
  if (cached) return cached;
  const api = read<{ version: string; methods: ApiMethod[] }>('api.json');
  const raw = read<Record<string, string[] | string>>('aliases.json');
  cached = {
    version: api.version,
    methods: api.methods,
    byName: new Map(api.methods.map((m) => [m.name.toLowerCase(), m])),
    examples: read<Example[]>('examples.json'),
    docs: read<Docs>('docs.json'),
    editions: read<Editions>('editions.json'),
    aliases: Object.entries(raw)
      .filter(([key]) => !key.startsWith('_'))
      .map(([key, methods]) => ({ phrases: key.split('|').map((p) => p.trim().toLowerCase()), methods: methods as string[] })),
  };
  return cached;
}

export const EDITION_ORDER: EditionId[] = ['lite', 'basic', 'professional', 'premium', 'ultimate'];

export function dataStamp(data: Data): string {
  return `phpGrid ${data.version} · docs imported ${data.docs.imported} from ${data.docs.source}`;
}
