// FILE: src/services/seeker/tracker/saved-answer-service.js
// Checks and saves answers to common application questions.

import { HttpError } from '../../../middleware/error-handler-middleware.js';
import {
  deleteSavedAnswer, listSavedAnswers, saveAnswer, toPublicSavedAnswer, MAXIMUM_SAVED_ANSWERS,
} from '../../../models/seeker/saved-answer-model.js';

const ANSWER_KEY_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
const MAXIMUM_KEY_LENGTH = 60;
const MAXIMUM_QUESTION_LENGTH = 300;
const MAXIMUM_ANSWER_LENGTH = 4000;

/** Questions most forms ask. The keys are fixed, so the extension can rely on them. */
export const COMMON_QUESTIONS = Object.freeze([
  { answerKey: 'work_authorization', question: 'Are you allowed to work in this country?' },
  { answerKey: 'visa_sponsorship', question: 'Will you need visa sponsorship now or later?' },
  { answerKey: 'notice_period', question: 'When can you start?' },
  { answerKey: 'expected_salary', question: 'What salary do you expect?' },
  { answerKey: 'willing_to_relocate', question: 'Are you willing to relocate?' },
  { answerKey: 'graduation_date', question: 'When do you graduate?' },
  { answerKey: 'portfolio_url', question: 'Link to your portfolio or GitHub' },
  { answerKey: 'about_you', question: 'Tell us about yourself' },
  { answerKey: 'why_this_role', question: 'Why do you want this role?' },
]);

const reject = (message) => { throw new HttpError(400, message, 'INVALID_SAVED_ANSWER'); };

function readText(value, fieldName, maximumLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > maximumLength) reject(`${fieldName} must be 1 to ${maximumLength} characters`);
  return text;
}

export async function readSavedAnswers(userId) {
  const answers = (await listSavedAnswers(userId)).map(toPublicSavedAnswer);
  const savedKeys = new Set(answers.map((answer) => answer.answerKey));
  return { answers, suggestedQuestions: COMMON_QUESTIONS.filter(({ answerKey }) => !savedKeys.has(answerKey)) };
}

/** Create or replace one answer. A common question may leave out its text. */
export async function writeSavedAnswer(userId, answerKey, body) {
  if (answerKey.length > MAXIMUM_KEY_LENGTH || !ANSWER_KEY_PATTERN.test(answerKey)) {
    reject('answerKey may use only a-z, 0-9 and single underscores');
  }
  const answer = readText(body?.answer, 'answer', MAXIMUM_ANSWER_LENGTH);
  const existing = await listSavedAnswers(userId);
  const saved = existing.find((entry) => entry.answerKey === answerKey);
  if (!saved && existing.length >= MAXIMUM_SAVED_ANSWERS) {
    throw new HttpError(409, `You can save up to ${MAXIMUM_SAVED_ANSWERS} answers`, 'SAVED_ANSWER_LIMIT_REACHED');
  }
  const knownQuestion = saved?.question ?? COMMON_QUESTIONS.find((entry) => entry.answerKey === answerKey)?.question;
  const question = readText(body?.question ?? knownQuestion, 'question', MAXIMUM_QUESTION_LENGTH);
  return toPublicSavedAnswer(await saveAnswer(userId, { answerKey, question, answer }));
}

export async function removeSavedAnswer(userId, answerKey) {
  if (!(await deleteSavedAnswer(userId, answerKey))) {
    throw new HttpError(404, 'Saved answer not found', 'SAVED_ANSWER_NOT_FOUND');
  }
}
