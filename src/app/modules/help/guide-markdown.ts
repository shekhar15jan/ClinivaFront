/**
 * A small, safe reader for the Cliniva guides. It turns the Markdown the guides use (headings, paragraphs, bullet and
 * numbered lists, tables, bold, italic and code) into plain data. The Help page draws that data with Angular text
 * bindings, never with innerHTML, so nothing in a guide can run as markup.
 */
export interface Seg {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

/** One block of a guide. Only the fields for its kind are filled; the others are empty, so templates stay simple. */
export interface GuideBlock {
  kind: 'h2' | 'h3' | 'p' | 'ul' | 'ol' | 'table';
  segments: Seg[];
  items: Seg[][];
  rows: Seg[][][];
}

const block = (kind: GuideBlock['kind'], part: Partial<GuideBlock> = {}): GuideBlock => ({
  kind,
  segments: [],
  items: [],
  rows: [],
  ...part,
});

/** Splits one line of text into plain, bold, italic and code pieces. */
export function inlineSegments(text: string): Seg[] {
  const out: Seg[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g;
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at) });
    const token = m[0];
    if (token.startsWith('**')) out.push({ text: token.slice(2, -2), bold: true });
    else if (token.startsWith('`')) out.push({ text: token.slice(1, -1), code: true });
    else out.push({ text: token.slice(1, -1), italic: true });
    last = at + token.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.length ? out : [{ text: '' }];
}

const isTableRow = (line: string): boolean => line.trim().startsWith('|');
const isTableDivider = (line: string): boolean => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line.trim());

function tableRow(line: string): Seg[][] {
  const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|');
  return cells.map((cell) => inlineSegments(cell.trim()));
}

/** Reads a guide body (front matter already removed) into blocks, in reading order. */
export function parseGuideMarkdown(markdown: string): GuideBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: GuideBlock[] = [];
  let paragraph: string[] = [];

  const flushParagraph = (): void => {
    if (paragraph.length) {
      blocks.push(block('p', { segments: inlineSegments(paragraph.join(' ')) }));
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === '') {
      flushParagraph();
      continue;
    }
    if (trimmed.startsWith('### ')) {
      flushParagraph();
      blocks.push(block('h3', { segments: inlineSegments(trimmed.slice(4)) }));
      continue;
    }
    if (trimmed.startsWith('## ')) {
      flushParagraph();
      blocks.push(block('h2', { segments: inlineSegments(trimmed.slice(3)) }));
      continue;
    }
    if (trimmed.startsWith('# ')) {
      flushParagraph();
      blocks.push(block('h2', { segments: inlineSegments(trimmed.slice(2)) }));
      continue;
    }
    if (/^[-*] /.test(trimmed)) {
      flushParagraph();
      const items: Seg[][] = [];
      while (i < lines.length && /^\s*[-*] /.test(lines[i])) {
        items.push(inlineSegments(lines[i].trim().slice(2)));
        i++;
      }
      i--;
      blocks.push(block('ul', { items }));
      continue;
    }
    if (/^\d+\. /.test(trimmed)) {
      flushParagraph();
      const items: Seg[][] = [];
      while (i < lines.length && /^\s*\d+\. /.test(lines[i])) {
        items.push(inlineSegments(lines[i].trim().replace(/^\d+\. /, '')));
        i++;
      }
      i--;
      blocks.push(block('ol', { items }));
      continue;
    }
    if (isTableRow(trimmed)) {
      flushParagraph();
      const rows: Seg[][][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        if (!isTableDivider(lines[i])) rows.push(tableRow(lines[i]));
        i++;
      }
      i--;
      blocks.push(block('table', { rows }));
      continue;
    }
    paragraph.push(trimmed);
  }
  flushParagraph();
  return blocks;
}
