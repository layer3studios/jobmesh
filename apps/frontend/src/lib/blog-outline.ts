// FILE: src/lib/blog-outline.ts
// Reading aids derived from a post's Markdown: the heading outline behind the
// contents rail, and the reading estimate in the byline. Pure, so both the
// server render and the tests see the same answer.
//
// The ids here MUST match the ones the h2 renderer puts on the headings, or
// the contents list scrolls nowhere. That is why slugifyHeading is exported
// and used by both rather than each side doing its own thing.

export interface OutlineEntry {
  id: string;
  text: string;
}

/** Words per minute for ordinary prose. Deliberately conservative. */
const WORDS_PER_MINUTE = 200;

/** Strip the Markdown that should not appear in a heading label or an id. */
function plainText(markdown: string): string {
  return markdown
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A URL fragment for a heading. Lower-cased ASCII words joined by hyphens,
 * which keeps anchors readable and shareable.
 */
export function slugifyHeading(text: string): string {
  return plainText(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'section';
}

/**
 * The post's H2 headings, in order, with unique ids.
 *
 * Only H2. H3 is used inside FAQ answers, and listing every question in the
 * contents rail would bury the actual structure of the article.
 *
 * Fenced code blocks are skipped so a commented-out heading inside an example
 * cannot appear in the outline.
 */
export function buildOutline(body: string): OutlineEntry[] {
  if (typeof body !== 'string' || !body) return [];

  const entries: OutlineEntry[] = [];
  const used = new Map<string, number>();
  let inFence = false;

  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;

    const match = /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;

    const text = plainText(match[1]);
    if (!text) continue;

    // Two headings with the same words would otherwise share an id, and every
    // link to the second would jump to the first.
    const base = slugifyHeading(text);
    const seen = used.get(base) ?? 0;
    used.set(base, seen + 1);
    entries.push({ id: seen === 0 ? base : `${base}-${seen + 1}`, text });
  }

  return entries;
}

/**
 * Minutes to read, rounded up, never zero.
 *
 * Counts the prose only: fenced code and table pipes inflate a word count
 * without taking proportionally longer to read, and an estimate that says
 * twelve minutes for a six-minute article is worse than none.
 */
export function readingMinutes(body: string): number {
  if (typeof body !== 'string' || !body) return 1;

  const prose = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/^\s*\|.*\|\s*$/gm, ' ')
    .replace(/[#>*_`|-]/g, ' ');

  const words = prose.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}
