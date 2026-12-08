// Text the tools return to the assistant: markdown, short, with the data's date at the end.
import { dataStamp, type ApiMethod, type Data, type Example } from './data.js';
import { describeEditions, methodAvailability } from './editions.js';

export const footer = (data: Data) => `\n\n---\n${dataStamp(data)}`;

export function methodSummary(data: Data, method: ApiMethod): string {
  const doc = data.docs.methods[method.name];
  const what = (doc?.description || method.comment || '').split('\n')[0];
  const editions = describeEditions(data, methodAvailability(data, method.name).editions);
  return `**${method.signature}** — ${editions}${what ? `\n  ${what}` : ''}`;
}

export function methodDetail(data: Data, method: ApiMethod): string {
  const doc = data.docs.methods[method.name];
  const available = methodAvailability(data, method.name);
  const parts = [`## ${method.signature}`, `**Editions:** ${describeEditions(data, available.editions)}`];
  for (const f of available.features) if (f.note) parts.push(`**Note:** ${f.note}`);
  if (available.editions === null) parts.push(`**Note:** ${data.editions.unlisted_note}`);
  const argFeatures = data.editions.features.filter((f) => f.match.some((m) => m.method === method.name && m.arg !== undefined));
  for (const f of argFeatures) {
    const m = f.match.find((x) => x.method === method.name)!;
    const when = m.values ? `argument ${m.arg! + 1} is ${m.values.map((v) => `"${v}"`).join(' or ')}` : m.kind === 'array' ? `argument ${m.arg! + 1} is an array` : `argument ${m.arg! + 1} is given`;
    parts.push(`**Edition by argument:** when ${when}, this is ${f.label}, which needs ${describeEditions(data, f.editions)}.${f.note ? ` ${f.note}` : ''}`);
  }

  if (doc?.description) parts.push(`### Description\n${doc.description}`);
  if (doc?.parameters) parts.push(`### Parameters\n${doc.parameters}`);
  if (doc?.remark) parts.push(`### Remark\n${doc.remark}`);
  if (!doc && method.comment) parts.push(`### From the source code\n${method.comment}\n\n(No page for this method on phpgrid.com.)`);
  if (doc && !doc.description && !doc.parameters) parts.push(`### Documentation\n${doc.markdown.slice(0, 3000)}`);
  if (doc?.examples.length) parts.push(`### Examples\n${doc.examples.map((e) => '```php\n' + e + '\n```').join('\n\n')}`);
  if (method.examples.length) parts.push(`### Demos that use it\n${method.examples.slice(0, 10).join(', ')}${method.examples.length > 10 ? `, and ${method.examples.length - 10} more` : ''} (open with get_example)`);
  if (doc) parts.push(`Docs: ${doc.url}`);
  return parts.join('\n\n');
}

export function exampleDetail(data: Data, example: Example): string {
  const link = data.docs.examples.find((l) => l.title.toLowerCase() === example.title.toLowerCase());
  return [
    `## ${example.title} (${example.file})`,
    example.lite ? 'Ships with phpGrid Lite and the full version.' : 'Full version only (not in phpGrid Lite).',
    '```php\n' + example.php + '\n```',
    `Calls: ${example.calls.join(', ')}`,
    link ? `Tutorial: ${link.url}` : '',
  ].filter(Boolean).join('\n\n');
}
