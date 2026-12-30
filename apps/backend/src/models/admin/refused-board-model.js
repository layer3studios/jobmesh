// FILE: src/models/admin/refused-board-model.js
// Job boards that refused to answer (HTTP 429 or 503), in `refused_boards`. One row
// per board, kept until the board is read again. Two things use it: the next run
// reads these boards first, and the clean-up never closes their jobs.

import { col } from '../../Db/connection.js';
import { isRefusalReason } from '../../core/board-request-helpers.js';

const COLLECTION = 'refused_boards';

/** Idempotent index setup. Called from server boot. */
export async function ensureRefusedBoardIndexes() {
  const collection = await col(COLLECTION);
  await collection.createIndex({ siteName: 1, name: 1 }, { unique: true, name: 'refused_boards_site_name' });
}

/** A site's refused boards, longest waiting first. */
export async function findRefusedBoards(siteName) {
  const collection = await col(COLLECTION);
  return collection.find({ siteName }, { projection: { _id: 0, name: 1, savedJobField: 1, savedJobPrefix: 1 } })
    .sort({ firstRefusedAt: 1 }).toArray();
}

/**
 * Bring the list up to date after a run that reached every board. A board that failed
 * for another reason, such as a timeout, stays listed if it already was: we still do
 * not know what is on it.
 */
export async function updateRefusedBoards(siteName, unreadBoards, refusedAt = new Date()) {
  const collection = await col(COLLECTION);
  await collection.deleteMany({ siteName, name: { $nin: unreadBoards.map((board) => board.name) } });
  for (const { name, savedJobField, savedJobPrefix, reason } of unreadBoards) {
    if (!isRefusalReason(reason)) continue;
    await collection.updateOne(
      { siteName, name },
      { $set: { savedJobField, savedJobPrefix, lastRefusedAt: refusedAt }, $setOnInsert: { firstRefusedAt: refusedAt } },
      { upsert: true },
    );
  }
}
