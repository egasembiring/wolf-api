import { createHash } from "node:crypto";
import { sendError } from "../function.js";

const RATE_LIMIT_SCRIPT = `
local now = tonumber(ARGV[1])
local bannedUntil = tonumber(redis.call("GET", KEYS[2]) or "0")

if bannedUntil > now then
  return {0, bannedUntil, 0}
end

local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("PEXPIRE", KEYS[1], tonumber(ARGV[3]))
end

local maxRequests = tonumber(ARGV[2])
if count > maxRequests then
  bannedUntil = now + tonumber(ARGV[4])
  redis.call("SET", KEYS[2], bannedUntil, "PX", tonumber(ARGV[4]))
  return {0, bannedUntil, 0}
end

return {1, count, maxRequests - count}
`;

const positiveInteger = (value, fallback, name) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
};

const redisEndpoint = (value) => {
  if (!value) return null;

  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("UPSTASH_REDIS_REST_URL must be a clean HTTPS URL");
  }

  return url.toString().replace(/\/$/, "");
};

export const createRateLimiter = (options = {}) => {
  const maxRequests = positiveInteger(
    options.maxRequests ?? process.env.RATE_LIMIT_MAX_REQUESTS,
    60,
    "RATE_LIMIT_MAX_REQUESTS"
  );
  const windowMs = positiveInteger(
    options.windowMs ?? process.env.RATE_LIMIT_WINDOW_MS,
    60_000,
    "RATE_LIMIT_WINDOW_MS"
  );
  const banMs = positiveInteger(
    options.banMs ?? process.env.RATE_LIMIT_BAN_MS,
    60_000,
    "RATE_LIMIT_BAN_MS"
  );
  const maxMemoryEntries = positiveInteger(
    options.maxMemoryEntries,
    10_000,
    "maxMemoryEntries"
  );
  const redisUrl = redisEndpoint(
    options.redisUrl === undefined
      ? process.env.UPSTASH_REDIS_REST_URL
      : options.redisUrl
  );
  const redisToken =
    options.redisToken === undefined
      ? process.env.UPSTASH_REDIS_REST_TOKEN
      : options.redisToken;

  if (Boolean(redisUrl) !== Boolean(redisToken)) {
    throw new Error(
      "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must both be configured"
    );
  }

  const fetcher = options.fetcher || globalThis.fetch;
  const now = options.now || Date.now;
  if (typeof fetcher !== "function") {
    throw new Error("A fetch implementation is required for rate limiting");
  }
  const redisTimeoutMs = positiveInteger(
    options.redisTimeoutMs,
    1500,
    "redisTimeoutMs"
  );
  const keyNamespace = options.keyNamespace ?? "wolf:ratelimit";
  if (!/^[A-Za-z0-9:_-]{1,60}$/.test(keyNamespace)) {
    throw new Error("keyNamespace must contain only letters, numbers, :, _ or -");
  }
  const memory = new Map();
  let lastCleanupAt = 0;
  let lastRedisWarningAt = Number.NEGATIVE_INFINITY;

  const cleanupMemory = (currentTime) => {
    if (currentTime - lastCleanupAt < 60_000) return;
    lastCleanupAt = currentTime;

    for (const [key, entry] of memory) {
      if (
        entry.bannedUntil <= currentTime &&
        entry.windowStart + windowMs <= currentTime
      ) {
        memory.delete(key);
      }
    }
  };

  const getClientKey = (req) => {
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    return createHash("sha256").update(String(ip).trim()).digest("hex");
  };

  const checkMemory = (clientKey, currentTime) => {
    cleanupMemory(currentTime);

    let entry = memory.get(clientKey);
    if (entry?.bannedUntil > currentTime) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: entry.bannedUntil - currentTime,
        resetAt: entry.bannedUntil
      };
    }

    const windowStart = Math.floor(currentTime / windowMs) * windowMs;
    if (!entry || entry.windowStart !== windowStart) {
      if (!entry && memory.size >= maxMemoryEntries) {
        const oldestKey = memory.keys().next().value;
        if (oldestKey !== undefined) memory.delete(oldestKey);
      }
      entry = { windowStart, count: 0, bannedUntil: 0 };
    }

    entry.count += 1;
    if (entry.count > maxRequests) {
      entry.bannedUntil = currentTime + banMs;
      entry.count = 0;
      memory.delete(clientKey);
      memory.set(clientKey, entry);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: banMs,
        resetAt: entry.bannedUntil
      };
    }

    memory.delete(clientKey);
    memory.set(clientKey, entry);
    return {
      allowed: true,
      remaining: maxRequests - entry.count,
      resetAt: windowStart + windowMs
    };
  };

  const checkRedis = async (clientKey, currentTime) => {
    const windowStart = Math.floor(currentTime / windowMs) * windowMs;
    const windowTtl = Math.max(1, windowStart + windowMs - currentTime);
    const counterKey = `${keyNamespace}:{${clientKey}}:${windowStart}`;
    const banKey = `${keyNamespace}:{${clientKey}}:ban`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), redisTimeoutMs);

    try {
      const response = await fetcher(redisUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redisToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify([
          "EVAL",
          RATE_LIMIT_SCRIPT,
          "2",
          counterKey,
          banKey,
          String(currentTime),
          String(maxRequests),
          String(windowTtl),
          String(banMs)
        ]),
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error("Redis request failed");
      }

      const payload = await response.json();
      if (payload?.error || !Array.isArray(payload?.result)) {
        throw new Error("Redis returned an invalid rate-limit response");
      }

      const [allowed, value, remaining] = payload.result.map(Number);
      if (![allowed, value, remaining].every(Number.isFinite)) {
        throw new Error("Redis returned an invalid rate-limit result");
      }

      if (allowed === 1) {
        return {
          allowed: true,
          remaining,
          resetAt: windowStart + windowMs
        };
      }

      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: Math.max(1, value - currentTime),
        resetAt: value
      };
    } finally {
      clearTimeout(timeout);
    }
  };

  return async (req, res, next) => {
    try {
      const currentTime = now();
      const clientKey = getClientKey(req);
      let decision;

      if (redisUrl) {
        try {
          decision = await checkRedis(clientKey, currentTime);
        } catch {
          if (currentTime - lastRedisWarningAt >= 60_000) {
            console.warn(
              "[RateLimit] Redis unavailable; using the in-memory limiter"
            );
            lastRedisWarningAt = currentTime;
          }
          decision = checkMemory(clientKey, currentTime);
        }
      } else {
        decision = checkMemory(clientKey, currentTime);
      }

      res.setHeader("RateLimit-Limit", String(maxRequests));
      res.setHeader("RateLimit-Remaining", String(decision.remaining));
      res.setHeader(
        "RateLimit-Reset",
        String(Math.ceil(decision.resetAt / 1000))
      );

      if (!decision.allowed) {
        const retryAfter = Math.max(
          1,
          Math.ceil((decision.retryAfterMs || 1000) / 1000)
        );
        res.setHeader("Retry-After", String(retryAfter));
        return sendError(
          res,
          `Too many requests. Retry in ${retryAfter} seconds.`,
          429
        );
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};

export const rateLimit = createRateLimiter();
