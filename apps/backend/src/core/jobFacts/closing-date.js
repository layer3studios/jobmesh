// FILE: src/core/jobFacts/closing-date.js
// The last day to apply: what the source's own field says, else a full date the posting
// states next to words such as "apply by". Anything less than that is null.
//
// A closing date is a CALENDAR DAY. It is stored as the end of that day in UTC, like the
// deadlines of `opportunities`, so show it in UTC: another time zone may name the next day.

import { toQuote } from './posting-text.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const ORDINAL = '(?:st|nd|rd|th)?';
/** 01/02/2027 is two different days, so dates in digits only count in ISO order. */
const DATE_FORMATS = [
  { pattern: new RegExp(`\\b(\\d{1,2})${ORDINAL}(?: of)? ${MONTH},? (20\\d\\d)\\b`, 'i'), read: ([, day, month, year]) => [year, month, day] },
  { pattern: new RegExp(`\\b${MONTH} (\\d{1,2})${ORDINAL},? (20\\d\\d)\\b`, 'i'), read: ([, month, day, year]) => [year, month, day] },
  { pattern: /\b(20\d\d)-(\d\d)-(\d\d)\b/, read: ([, year, month, day]) => [year, month, day] },
];
const CLOSING_WORDS = /\b(?:apply (?:by|until|no later than)|applications? (?:window )?(?:(?:will |must |should )?(?:be )?(?:closes?|closed|close on|due|accepted until|received by|submitted by|open until))|(?:application|submission) deadline|deadline (?:to apply|for applications?|for applying)|closing date|last (?:date|day) (?:to apply|for applications?|of application)|accepting applications (?:until|through))\b/i;
/** "Open until at least 10 January" is the earliest day it may close, not the day it does. */
const NOT_A_CLOSING_DAY = /\b(?:at least|or until|until filled|anticipated|expected|estimated|approximately|minimum of|extended|visa|h-?1b)\b/i;
/** The date must follow the words closely, or it belongs to something else. */
const MAXIMUM_DISTANCE = 40;
const LONGEST_OPEN_MILLISECONDS = 2 * 365 * 86_400_000;

function toEndOfDay(yearText, monthText, dayText) {
  const month = /^\d+$/.test(monthText) ? Number(monthText) - 1 : MONTHS.indexOf(monthText.slice(0, 3).toLowerCase());
  const date = new Date(Date.UTC(Number(yearText), month, Number(dayText), 23, 59, 59));
  return date.getUTCMonth() === month && date.getUTCDate() === Number(dayText) ? date : null; // 31 February
}

/** The day a source's own field names. "2027-01-05T02:45:00-05:00" is 5 January. */
function readSourceDate(value) {
  const match = /^(20\d\d)-(\d\d)-(\d\d)/.exec(String(value ?? '').trim());
  return match ? toEndOfDay(match[1], match[2], match[3]) : null;
}

function findDateAfter(sentence, start) {
  const found = DATE_FORMATS
    .map(({ pattern, read }) => ({ read, match: pattern.exec(sentence.slice(start)) }))
    .filter(({ match }) => match && match.index <= MAXIMUM_DISTANCE)
    .sort((left, right) => left.match.index - right.match.index)[0];
  return found ? toEndOfDay(...found.read(found.match)) : null;
}

export function readClosingDate(job, sentences) {
  const unknown = { closesAt: null, closesAtQuote: null };
  const sourceDate = readSourceDate(job.sourceClosingDate);
  if (sourceDate) return { closesAt: sourceDate, closesAtQuote: `Closing date: ${sourceDate.toISOString().slice(0, 10)}` };

  const postedAt = new Date(job.PostedDate ?? job.createdAt ?? Date.now());
  let answer = null;
  for (const sentence of sentences) {
    const words = CLOSING_WORDS.exec(sentence);
    if (!words || NOT_A_CLOSING_DAY.test(sentence)) continue;
    const closesAt = findDateAfter(sentence, words.index + words[0].length);
    // A day before the job was posted was left over from an earlier round.
    if (!closesAt || closesAt < postedAt || closesAt - postedAt > LONGEST_OPEN_MILLISECONDS) continue;
    if (answer && answer.closesAt.getTime() !== closesAt.getTime()) return unknown; // it names two days
    answer ??= { closesAt, closesAtQuote: toQuote(sentence, words.index) };
  }
  return answer ?? unknown;
}
