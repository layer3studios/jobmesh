// FILE: src/core/jobFacts/posting-text.js
// A posting as sentences, and short word-for-word quotes from it.
//
// List items and paragraphs end a sentence. Without that, "3 years of Java" and
// "Nice to have: React" run together and a rule reads one as part of the other.

import he from 'he';

const MAXIMUM_QUOTE_LENGTH = 200;
const BLOCK_END = /<\/(?:p|li|div|h[1-6]|tr|td|ul|ol|section)>|<br\s*\/?>/gi;
const SENTENCE_BREAK = /\n+|(?<=[.!?])\s+(?=["'“(]?[A-Z0-9])|\s*[•●▪·]\s+/;

/** HTML (even when it is escaped twice, as Greenhouse sends it) or plain text → sentences. */
export function toSentences(description) {
  const html = he.decode(String(description ?? ''));
  return he.decode(html.replace(BLOCK_END, '\n').replace(/<[^>]*>/g, ' '))
    .split(SENTENCE_BREAK)
    .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
    .filter((sentence) => sentence.length > 1);
}

/** The sentence itself, or the part of it around the match when it is long. */
export function toQuote(sentence, matchIndex = 0) {
  const text = sentence.trim();
  if (text.length <= MAXIMUM_QUOTE_LENGTH) return text;
  let start = Math.max(0, Math.min(matchIndex - 60, text.length - MAXIMUM_QUOTE_LENGTH));
  if (start > 0) start = text.indexOf(' ', start) + 1; // begin on a whole word
  const cut = text.slice(start, start + MAXIMUM_QUOTE_LENGTH);
  return (start + MAXIMUM_QUOTE_LENGTH < text.length ? cut.slice(0, cut.lastIndexOf(' ')) : cut).trim();
}

/** The first sentence a pattern matches, as { match, sentence, quote }, or null. */
export function findSentence(sentences, pattern, isExcluded = () => false) {
  for (const sentence of sentences) {
    const match = pattern.exec(sentence);
    if (match && !isExcluded(sentence)) return { match, sentence, quote: toQuote(sentence, match.index) };
  }
  return null;
}
