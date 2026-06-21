import { getRedis } from "./redis";
import type { ChatMessage } from "./gemini";

// Recent-turn hot cache. Always a cache in front of Postgres — never the source
// of truth. A miss or Redis error falls back to the DB transparently.

export type Turn = { role: "user" | "assistant"; content: string };

const MAX_TURNS = 20;
const TTL_SECONDS = 86_400; // 1 day

function key(conversationId: string): string {
  return `conv:${conversationId}:recent`;
}

// Returns cached turns, or null on a miss/error so the caller loads from Postgres.
export async function getCachedTurns(
  conversationId: string,
): Promise<Turn[] | null> {
  const redis = getRedis();
  if (!redis) return null;
  try {
    const raw = await redis.lrange(key(conversationId), 0, -1);
    if (raw.length === 0) return null;
    return raw.map((s) => JSON.parse(s) as Turn);
  } catch {
    return null;
  }
}

// Replace the cached list with a known-good window from Postgres.
export async function primeCache(
  conversationId: string,
  turns: Turn[],
): Promise<void> {
  const redis = getRedis();
  if (!redis || turns.length === 0) return;
  try {
    const k = key(conversationId);
    const recent = turns.slice(-MAX_TURNS);
    await redis
      .multi()
      .del(k)
      .rpush(k, ...recent.map((t) => JSON.stringify(t)))
      .expire(k, TTL_SECONDS)
      .exec();
  } catch {
    // best effort
  }
}

// Append new turns after they have been persisted, trimming to the window.
export async function appendTurns(
  conversationId: string,
  turns: Turn[],
): Promise<void> {
  const redis = getRedis();
  if (!redis || turns.length === 0) return;
  try {
    const k = key(conversationId);
    await redis
      .multi()
      .rpush(k, ...turns.map((t) => JSON.stringify(t)))
      .ltrim(k, -MAX_TURNS, -1)
      .expire(k, TTL_SECONDS)
      .exec();
  } catch {
    // best effort
  }
}

export function turnsToChatMessages(turns: Turn[]): ChatMessage[] {
  return turns.map((t) => ({ role: t.role, content: t.content }));
}

export { MAX_TURNS };
