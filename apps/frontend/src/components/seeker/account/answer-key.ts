// FILE: src/components/seeker/account/answer-key.ts

const LONGEST_KEY_BASE = 50;

/** A key for a question the user wrote: a-z, 0-9 and single underscores, not used yet. */
export function toAnswerKey(question: string, usedKeys: string[]): string {
  const words = question.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, LONGEST_KEY_BASE).replace(/^_+|_+$/g, '');
  const base = words || 'question';
  if (!usedKeys.includes(base)) return base;
  let number = 2;
  while (usedKeys.includes(`${base}_${number}`)) number += 1;
  return `${base}_${number}`;
}
