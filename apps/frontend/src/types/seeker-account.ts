// FILE: src/types/seeker-account.ts
// Saved answers and connected apps, as /api/seeker/saved-answers and /connected-apps send them.

export interface CommonQuestion { answerKey: string; question: string }
export interface SavedAnswer extends CommonQuestion { answer: string; updatedAt: string }
export interface SavedAnswerList { answers: SavedAnswer[]; suggestedQuestions: CommonQuestion[] }

export interface ConnectedApp {
  id: string;
  /** Chosen by the app itself, so always show it with `host`. */
  name: string;
  host: string;
  scopes: string[];
  connectedAt: string;
  lastRenewedAt: string | null;
}
