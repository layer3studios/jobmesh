// FILE: src/core/jobFacts/language.js
// Is this posting written in English? Decided by its small everyday words, which no
// posting can avoid and which differ between languages.

const SMALL_WORDS = {
  english: 'the and of to in for with you your our we are is will on as at be an or this that have from by who what their',
  german: 'und der die das mit für von zu den ist wir sie ein eine im auf dich deine du bei als oder dir unser unsere sind werden zum zur',
  dutch: 'de het een en van je met voor bij zijn wij ons onze jij jouw als aan op te dat wat niet ook naar binnen',
  french: 'le la les des et une un pour avec vous nous dans sur est votre notre au aux du en vos nos sont par',
  spanish: 'el los las una para con que por del se su nuestro nuestra es en y como más tu tus al son',
  portuguese: 'os as uma para com que por do da dos das em se nosso nossa você são ao mais e o não',
  italian: 'il gli una per con che di del della nel si sono e la le nostro tuo un alla dei',
  polish: 'i w na z do się oraz dla jest nie że od po przez jak lub pracy',
  swedish: 'och att för med som är på av en ett du vi din vår till har om',
};
const WORD_SETS = Object.entries(SMALL_WORDS).map(([language, words]) => [language, new Set(words.split(' '))]);

const MINIMUM_WORDS = 25;
const MINIMUM_ENGLISH_SHARE = 0.12;
const MINIMUM_OTHER_SHARE = 0.1;
const MAXIMUM_NON_LATIN_SHARE = 0.15;
const MAXIMUM_WORDS_READ = 1_500;

const shareOf = (part, whole) => (whole === 0 ? 0 : part / whole);

function isMostlyNonLatin(text) {
  const letters = text.match(/\p{L}/gu) ?? [];
  const latinLetters = text.match(/\p{Script=Latin}/gu) ?? [];
  return letters.length > 0 && 1 - shareOf(latinLetters.length, letters.length) > MAXIMUM_NON_LATIN_SHARE;
}

/** 'english', 'other', or 'unknown' when there is too little text to tell. */
export function detectPostingLanguage(title, text) {
  if (isMostlyNonLatin(String(title ?? ''))) return 'other';
  const sample = String(text ?? '').slice(0, 12_000);
  if (isMostlyNonLatin(sample)) return 'other';
  const words = (sample.toLowerCase().match(/\p{L}+/gu) ?? []).slice(0, MAXIMUM_WORDS_READ);
  if (words.length < MINIMUM_WORDS) return 'unknown';

  const shares = Object.fromEntries(WORD_SETS.map(
    ([language, wordSet]) => [language, shareOf(words.filter((word) => wordSet.has(word)).length, words.length)]));
  const { english, ...others } = shares;
  const strongestOther = Math.max(...Object.values(others));
  if (english >= MINIMUM_ENGLISH_SHARE && english > strongestOther) return 'english';
  return strongestOther >= MINIMUM_OTHER_SHARE ? 'other' : 'unknown';
}

/** The language a source declares only decides when the text itself is too short. */
export function isEnglishPosting(title, text, sourceLanguage) {
  const language = detectPostingLanguage(title, text);
  if (language !== 'unknown') return language === 'english';
  return !sourceLanguage || /^en/i.test(sourceLanguage);
}
