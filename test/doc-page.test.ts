import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseDocPage, parseSidebar } from '../scripts/lib/doc-page.js';

const html = readFileSync(new URL('./fixtures/set_col_edittype.html', import.meta.url), 'utf8');

describe('parseDocPage', () => {
  const page = parseDocPage(html);

  it('reads the title without the parentheses', () => {
    expect(page.title).toBe('set_col_edittype()');
  });

  it('splits the body into its sections', () => {
    expect(page.description).toMatch(/^Set control of a specific column used for grid editing/);
    expect(page.remark).toMatch(/Text and textarea are set automatically/);
    expect(page.parameters).toMatch(/\$col_name: Column name/);
    expect(page.parameters).toMatch(/- autocomplete/);
  });

  it('turns the highlighted code blocks into plain PHP', () => {
    expect(page.examples.length).toBeGreaterThanOrEqual(2);
    expect(page.examples[0]).toContain('$dg -> set_col_edittype("isActive", "checkbox", "1:0");');
    expect(page.examples.join('\n')).not.toMatch(/<span|&#|&quot;/);
  });

  it('leaves out related posts, sharing links and the sidebar', () => {
    expect(page.markdown).not.toMatch(/Related Posts|twitter|Get My Awesome Grid/i);
  });
});

describe('parseSidebar', () => {
  const entries = parseSidebar(html);

  it('lists the documentation pages with their slugs', () => {
    expect(entries).toContainEqual({ slug: 'enable_editedit', label: 'enable_edit()', method: 'enable_edit', paid: true });
    expect(entries).toContainEqual({ slug: 'set_col_readonly', label: 'set_col_readonly()', method: 'set_col_readonly', paid: false });
    expect(entries.find((e) => e.slug === 'set_col_edittype')).toBeUndefined(); // a page doesn't link itself
    expect(entries.length).toBeGreaterThan(80);
  });

  it('maps the constructor page and keeps guides without a method', () => {
    expect(entries.find((e) => e.slug === 'construct-our-phpgrid')?.method).toBe('__construct');
    expect(entries.find((e) => e.slug === 'installation')?.method).toBeNull();
  });
});
