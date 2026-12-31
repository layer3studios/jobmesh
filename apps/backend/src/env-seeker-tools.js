// FILE: src/env-seeker-tools.js
// Settings for the seeker tools: resume match, resume fixes, cold email, tracker and
// interview prep. Separate from env.js because both backend branches edit that file.

const readCount = (value, fallback) => {
  const count = Number.parseInt(value ?? '', 10);
  return Number.isInteger(count) && count >= 0 ? count : fallback;
};

/** AI requests one user may make per UTC day, over all tools. 0 turns AI off for them. */
export const SEEKER_AI_DAILY_LIMIT = readCount(process.env.SEEKER_AI_DAILY_LIMIT, 20);
