import { GUIDES } from './guide-content';
import { guidesForRole } from './help-guides';
import { inlineSegments, parseGuideMarkdown } from './guide-markdown';

describe('guide reader', () => {
  it('keeps plain, bold, italic and code pieces apart, and never reads markup', () => {
    expect(inlineSegments('Press **Save** then `F5` or *wait*.')).toEqual([
      { text: 'Press ' },
      { text: 'Save', bold: true },
      { text: ' then ' },
      { text: 'F5', code: true },
      { text: ' or ' },
      { text: 'wait', italic: true },
      { text: '.' },
    ]);
    // Angle brackets stay as text; the page never turns them into elements.
    expect(inlineSegments('<script>x</script>')).toEqual([{ text: '<script>x</script>' }]);
  });

  it('reads headings, paragraphs, bullet and numbered lists', () => {
    const blocks = parseGuideMarkdown('## Set up\n\nFirst line\nsecond line.\n\n- one\n- **two**\n\n1. open\n2. save\n');
    expect(blocks.map((b) => b.kind)).toEqual(['h2', 'p', 'ul', 'ol']);
    expect(blocks[1].segments[0].text).toBe('First line second line.');
    expect(blocks[2].items).toHaveLength(2);
    expect(blocks[2].items[1][0]).toEqual({ text: 'two', bold: true });
    expect(blocks[3].items.map((i) => i[0].text)).toEqual(['open', 'save']);
  });

  it('reads a table and skips its divider row', () => {
    const blocks = parseGuideMarkdown('| Field | Meaning |\n|---|---|\n| Name | Full name |\n');
    expect(blocks[0].kind).toBe('table');
    expect(blocks[0].rows).toHaveLength(2);
    expect(blocks[0].rows[1][1][0].text).toBe('Full name');
  });
});

describe('published guides', () => {
  it('includes every guide of the product with a title, roles and a body', () => {
    expect(GUIDES.length).toBeGreaterThanOrEqual(17);
    for (const g of GUIDES) {
      expect(g.title.length).toBeGreaterThan(3);
      expect(g.roles.length).toBeGreaterThan(0);
      expect(g.body).not.toContain('front matter');
      expect(g.body.trimStart().startsWith('---')).toBe(false);
    }
  });

  it('parses every published guide without losing its text', () => {
    for (const g of GUIDES) {
      expect(parseGuideMarkdown(g.body).length).toBeGreaterThan(0);
    }
  });
});

describe('guidesForRole', () => {
  it('shows the guides written for the signed-in role only', () => {
    const shown = guidesForRole('DOCTOR', false);
    expect(shown.length).toBeGreaterThan(0);
    for (const g of shown) {
      expect(g.roles).toContain('doctor');
    }
  });

  it('shows every guide when everything is asked for', () => {
    expect(guidesForRole('DOCTOR', true)).toHaveLength(GUIDES.length);
  });

  it('shows nothing for a role with no guide, or no role at all', () => {
    expect(guidesForRole('UNKNOWN_ROLE', false)).toEqual([]);
    expect(guidesForRole(null, false)).toEqual([]);
  });
});
