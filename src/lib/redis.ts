import Redis from "ioredis";

// Lazy singleton. Returns null when REDIS_URL is unset so every caller treats
// Redis as an optional cache/limit store — the app must keep working without it.
let client: Redis | null = null;
let tried = false;

export function getRedis(): Redis | null {
  if (tried) return client;
  tried = true;

  const url = process.env.REDIS_URL;
  if (!url) return null;

  client = new Redis(url, {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    lazyConnect: false,
  });

  // Swallow connection errors — callers fall back to Postgres / fail open.
  client.on("error", () => {});

  return client;
}
