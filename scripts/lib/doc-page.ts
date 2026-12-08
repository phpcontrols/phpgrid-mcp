// Turns a phpgrid.com documentation page (WordPress) into plain sections.
import { HTMLElement, Node, NodeType, parse } from 'node-html-parser';

export interface DocPage {
  title: string;
  parameters: string;
  description: string;
  remark: string;
  examples: string[];
  markdown: string; // the whole body, for pages that don't follow the usual sections
}

export interface SidebarEntry {
  slug: string;
  label: string;
  method: string | null;
  paid: boolean; // the docs mark paid-only methods with "*"
}

const SECTION = /^-?\s*(Parameters?(?:\(s\))?|Description|Remarks?|Examples?(?:\(s\))?)\s*:\s*(.*)$/i;

const decode = (text: string): string =>
  parse(`<div>${text}</div>`).text.replace(/ /g, ' ');

function codeBlock(container: HTMLElement): string {
  const cells = container.querySelectorAll('td').filter((td) => !td.classList.contains('line-numbers'));
  const raw = (cells[0] ?? container).innerHTML.replace(/<br\s*\/?>\r?\n?/gi, '\n').replace(/<[^>]+>/g, '');
  return decode(raw).replace(/[ \t]+$/gm, '').trim();
}

// Renders the body as markdown-like text: lists as "- " with two spaces per level.
function render(node: Node, depth: number, out: string[]): void {
  if (node.nodeType === NodeType.TEXT_NODE) {
    out.push(decode(node.rawText).replace(/\s+/g, ' '));
    return;
  }
  if (node.nodeType !== NodeType.ELEMENT_NODE) return;
  const el = node as HTMLElement;
  const tag = el.rawTagName?.toLowerCase();

  if (el.classList.contains('codecolorer-container')) {
    out.push(`\n\`\`\`php\n${codeBlock(el)}\n\`\`\`\n`);
    return;
  }
  if (el.classList.contains('rp4wp-related-posts') || tag === 'script' || tag === 'style') return;
  if (tag === 'br') {
    out.push('\n');
    return;
  }
  if (tag === 'li') {
    out.push(`\n${'  '.repeat(Math.max(depth - 1, 0))}- `);
    el.childNodes.forEach((child) => render(child, depth, out));
    return;
  }
  const nested = tag === 'ul' || tag === 'ol' ? depth + 1 : depth;
  const block = ['p', 'div', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'table', 'pre'].includes(tag ?? '');
  if (block) out.push('\n');
  el.childNodes.forEach((child) => render(child, nested, out));
  if (block) out.push('\n');
}

function tidy(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/\s+$/, '').replace(/^(\s*- )\s+/, '$1'))
    .filter((line, i, lines) => line.trim() !== '' || (lines[i - 1] ?? '').trim() !== '')
    .join('\n')
    .replace(/^\s*-\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function outdent(lines: string[]): string {
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return tidy(lines.map((l) => l.slice(cut)).join('\n'));
}

export function parseDocPage(html: string): DocPage {
  const root = parse(html);
  const title = decode(root.querySelector('h2.post-title')?.innerHTML ?? '').trim();
  const body = root.querySelector('.post-content');
  if (!body) throw new Error(`no .post-content on page "${title}"`);

  const out: string[] = [];
  render(body, 0, out);
  const markdown = tidy(out.join(''));
  const examples = body.querySelectorAll('.codecolorer-container').map(codeBlock);

  const sections: Record<string, string[]> = {};
  let current: string | null = null;
  for (const line of markdown.split('\n')) {
    const match = line.match(SECTION);
    if (match && !line.startsWith(' ')) {
      current = match[1].toLowerCase().replace(/\(s\)$/, '').replace(/s$/, '');
      sections[current] = match[2] ? [`  ${match[2]}`] : [];
      continue;
    }
    if (current) sections[current].push(line);
  }
  const section = (name: string): string =>
    outdent(sections[name] ?? []).replace(/```php[\s\S]*?```/g, '').replace(/^- /, '').trim();

  return {
    title,
    parameters: section('parameter'),
    description: section('description'),
    remark: section('remark'),
    examples,
    markdown,
  };
}

export interface ExampleLink {
  title: string;
  url: string;
  topic: string | null;
  paid: boolean; // tagged "Pro": available in commercial licenses
}

// The list on https://phpgrid.com/example/.
export function parseExampleIndex(html: string, base = 'https://phpgrid.com'): ExampleLink[] {
  const links: ExampleLink[] = [];
  const seen = new Set<string>();
  for (const a of parse(html).querySelectorAll('[data-ex-item] a, a.ex-step')) {
    const href = a.getAttribute('href');
    if (!href || !/^\/(example|documentation|knowledgebase)\//.test(href) || seen.has(href)) continue;
    seen.add(href);
    let topic: string | null = null;
    for (let p = a.parentNode; p; p = p.parentNode) {
      if (p.getAttribute?.('data-topic')) {
        topic = decode(p.getAttribute('data-topic')!);
        break;
      }
    }
    const spans = a.querySelectorAll('span');
    const title = decode((spans[0] ?? a).innerHTML).replace(/\s+/g, ' ').trim();
    links.push({ title, url: base + href, topic, paid: a.querySelector('.ex-tag--pro') !== null });
  }
  return links;
}

export function parseSidebar(html: string): SidebarEntry[] {
  const seen = new Set<string>();
  const entries: SidebarEntry[] = [];
  for (const a of parse(html).querySelectorAll('a')) {
    const slug = a.getAttribute('href')?.match(/^\.\.\/([a-z0-9_-]+)\/index\.html$/)?.[1];
    const text = decode(a.innerHTML).replace(/\s+/g, ' ').trim();
    if (!slug || !text || a.getAttribute('rel') || seen.has(slug)) continue;
    seen.add(slug);
    const paid = /\*\s*$/.test(text);
    const label = text.replace(/\s*\*\s*$/, '');
    const name = label.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*\(/)?.[1] ?? null;
    entries.push({ slug, label, method: slug === 'construct-our-phpgrid' ? '__construct' : name, paid });
  }
  return entries;
}
