// FILE: src/models/seeker/saved-answer-model.js
// saved_answers: a student's answers to common application questions, one row per
// answerKey, for the browser extension and the app to fill in later.

import { col } from '../../Db/connection.js';
import { toOid } from './seeker-user-shared-helpers.js';

const answersCol = () => col('saved_answers');
export const MAXIMUM_SAVED_ANSWERS = 50;

/** Idempotent index setup. Called on boot. */
export async function ensureSavedAnswerIndexes() {
  await (await answersCol()).createIndex(
    { userId: 1, answerKey: 1 },
    { name: 'saved_answers_userId_answerKey', unique: true },
  );
}

export const toPublicSavedAnswer = ({ answerKey, question, answer, updatedAt }) => ({
  answerKey, question, answer, updatedAt,
});

export async function listSavedAnswers(userId) {
  return (await answersCol()).find({ userId: toOid(userId) }).sort({ answerKey: 1 }).toArray();
}

export async function saveAnswer(userId, { answerKey, question, answer }, now = new Date()) {
  return (await answersCol()).findOneAndUpdate(
    { userId: toOid(userId), answerKey },
    { $set: { question, answer, updatedAt: now }, $setOnInsert: { createdAt: now } },
    { upsert: true, returnDocument: 'after' },
  );
}

export async function deleteSavedAnswer(userId, answerKey) {
  return (await (await answersCol()).deleteOne({ userId: toOid(userId), answerKey })).deletedCount > 0;
}
