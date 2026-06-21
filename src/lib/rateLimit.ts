import { getRedis } from "./redis";

// Defaults mirror the Gemini free-tier quota; override per environment.
const RPM = Number(process.env.RATE_LIMIT_PER_MIN) || 5;
const RPD = Number(process.env.RATE_LIMIT_PER_DAY) || 20;

export type RateResult = { ok: boolean; message?: string };

async function bump(
  redis: NonNullable<ReturnType<typeof getRedis>>,
  key: string,
  ttlSeconds: number,
): Promise<number> {
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, ttlSeconds);
  return count;
}

// Two layered counters per scope:
//   - "global"  protects the shared Gemini API key's quota across all users.
//   - per-user  stops a single caller hogging the global budget.
// Fails OPEN: if Redis is absent or errors, requests are allowed so chat keeps
// working — rate limiting is a safety layer, never a hard dependency.
export async function checkRateLimit(scope: string): Promise<RateResult> {
  const redis = getRedis();
  if (!redis) return { ok: true };

  try {
    for (const prefix of ["rl:global", `rl:${scope}`]) {
      const perMin = await bump(redis, `${prefix}:min`, 60);
      if (perMin > RPM) {
        return {
          ok: false,
          message: `Rate limit reached (${RPM}/min). Please wait a few seconds and try again.`,
        };
      }
      const perDay = await bump(redis, `${prefix}:day`, 86_400);
      if (perDay > RPD) {
        return {
          ok: false,
          message: `Daily limit reached (${RPD}/day). Try again tomorrow.`,
        };
      }
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

// Best-effort client IP for unauthenticated routes.
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}
