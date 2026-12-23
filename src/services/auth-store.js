import { createHash } from "node:crypto";

const clone = (value) => value === undefined ? undefined : structuredClone(value);

export const createMemoryAuthStore = () => {
  const users = new Map();
  const emailIndex = new Map();
  const sessions = new Map();
  const userSessions = new Map();
  const keys = new Map();
  const userKeys = new Map();
  const usage = new Map();

  return {
    ready: true,
    async createUser(emailHash, user) {
      if (emailIndex.has(emailHash)) return false;
      emailIndex.set(emailHash, user.id);
      users.set(user.id, clone(user));
      return true;
    },
    async getUserByEmailHash(emailHash) {
      const id = emailIndex.get(emailHash);
      return id ? clone(users.get(id)) ?? null : null;
    },
    async getUser(id) {
      return clone(users.get(id)) ?? null;
    },
    async createSession(sessionHash, userId, expiresAt) {
      sessions.set(sessionHash, { userId, expiresAt });
      const hashes = userSessions.get(userId) ?? new Set();
      hashes.add(sessionHash);
      userSessions.set(userId, hashes);
    },
    async getSession(sessionHash, now) {
      const session = sessions.get(sessionHash);
      if (!session) return null;
      if (session.expiresAt <= now) {
        await this.deleteSession(sessionHash);
        return null;
      }
      return session.userId;
    },
    async deleteSession(sessionHash) {
      const userId = sessions.get(sessionHash)?.userId;
      sessions.delete(sessionHash);
      if (userId) {
        const hashes = userSessions.get(userId);
        hashes?.delete(sessionHash);
        if (hashes?.size === 0) userSessions.delete(userId);
      }
    },
    async deleteUserSessions(userId) {
      const hashes = userSessions.get(userId);
      if (!hashes) return 0;
      for (const hash of hashes) sessions.delete(hash);
      userSessions.delete(userId);
      return hashes.size;
    },
    async updateUserPassword(userId, password) {
      const user = users.get(userId);
      if (!user) return false;
      users.set(userId, { ...user, password: clone(password) });
      return true;
    },
    async createApiKey(keyHash, key, maxKeys) {
      if (keys.has(keyHash)) return false;
      const hashes = userKeys.get(key.userId) ?? new Set();
      if (hashes.size >= maxKeys) return "limit";
      keys.set(keyHash, clone(key));
      hashes.add(keyHash);
      userKeys.set(key.userId, hashes);
      return true;
    },
    async getApiKey(keyHash) {
      return clone(keys.get(keyHash)) ?? null;
    },
    async listApiKeys(userId) {
      return [...(userKeys.get(userId) ?? [])]
        .map((keyHash) => clone(keys.get(keyHash)))
        .filter(Boolean)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async revokeApiKey(userId, keyId) {
      const hashes = userKeys.get(userId);
      if (!hashes) return false;
      for (const keyHash of hashes) {
        if (keys.get(keyHash)?.id !== keyId) continue;
        hashes.delete(keyHash);
        keys.delete(keyHash);
        return true;
      }
      return false;
    },
    async incrementUsage(ownerId, keyId, period) {
      const increment = (id) => {
        const usageKey = `${id}:${period}`;
        const next = (usage.get(usageKey) ?? 0) + 1;
        usage.set(usageKey, next);
        return next;
      };
      return { ownerTotal: increment(ownerId), keyTotal: increment(keyId) };
    },
    async getUsage(ownerId, keyId, period) {
      return {
        ownerTotal: usage.get(`${ownerId}:${period}`) ?? 0,
        keyTotal: usage.get(`${keyId}:${period}`) ?? 0
      };
    }
  };
};

const createUpstashAuthStore = ({ url, token, prefix, fetcher, timeoutMs }) => {
  const run = async (command) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetcher(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(command),
        signal: controller.signal
      });
      if (!response.ok) throw new Error("Authentication storage request failed");
      const payload = await response.json();
      if (payload?.error) throw new Error("Authentication storage rejected a command");
      return payload?.result;
    } catch {
      const error = new Error("Authentication storage is unavailable");
      error.statusCode = 503;
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  };

  const userKey = (id) => `${prefix}:user:${id}`;
  const keySet = (id) => `${prefix}:user-keys:${id}`;
  const sessionSet = (id) => `${prefix}:user-sessions:${id}`;
  const parseJson = (value) => {
    if (typeof value !== "string") return null;
    try {
      return JSON.parse(value);
    } catch {
      throw new Error("Authentication storage returned invalid data");
    }
  };

  return {
    ready: true,
    async createUser(emailHash, user) {
      const result = await run([
        "EVAL",
        "if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end; redis.call('SET', KEYS[1], ARGV[1]); redis.call('SET', KEYS[2], ARGV[2]); return 1",
        "2",
        `${prefix}:email:${emailHash}`,
        userKey(user.id),
        user.id,
        JSON.stringify(user)
      ]);
      return Number(result) === 1;
    },
    async getUserByEmailHash(emailHash) {
      const id = await run(["GET", `${prefix}:email:${emailHash}`]);
      return id ? parseJson(await run(["GET", userKey(id)])) : null;
    },
    async getUser(id) {
      return parseJson(await run(["GET", userKey(id)]));
    },
    async createSession(sessionHash, userId, expiresAt, currentTime = Date.now()) {
      const ttl = Math.max(1, Math.ceil((expiresAt - currentTime) / 1000));
      await run([
        "EVAL",
        "redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2]); redis.call('SADD', KEYS[2], ARGV[3]); redis.call('EXPIRE', KEYS[2], ARGV[2]); return 1",
        "2",
        `${prefix}:session:${sessionHash}`,
        sessionSet(userId),
        userId,
        String(ttl),
        sessionHash
      ]);
    },
    async getSession(sessionHash) {
      return run(["GET", `${prefix}:session:${sessionHash}`]);
    },
    async deleteSession(sessionHash) {
      await run([
        "EVAL",
        "local userId = redis.call('GET', KEYS[1]); if not userId then return 0 end; redis.call('DEL', KEYS[1]); redis.call('SREM', ARGV[1] .. userId, ARGV[2]); return 1",
        "1",
        `${prefix}:session:${sessionHash}`,
        `${prefix}:user-sessions:`,
        sessionHash
      ]);
    },
    async deleteUserSessions(userId) {
      const count = await run([
        "EVAL",
        "local sessions = redis.call('SMEMBERS', KEYS[1]); for _, token in ipairs(sessions) do redis.call('DEL', ARGV[1] .. token) end; redis.call('DEL', KEYS[1]); return #sessions",
        "1",
        sessionSet(userId),
        `${prefix}:session:`
      ]);
      return Number(count);
    },
    async updateUserPassword(userId, password) {
      const updated = await run([
        "EVAL",
        "local raw = redis.call('GET', KEYS[1]); if not raw then return 0 end; local user = cjson.decode(raw); user.password = cjson.decode(ARGV[1]); redis.call('SET', KEYS[1], cjson.encode(user)); return 1",
        "1",
        userKey(userId),
        JSON.stringify(password)
      ]);
      return Number(updated) === 1;
    },
    async createApiKey(keyHash, key, maxKeys) {
      const result = await run([
        "EVAL",
        "if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end; if redis.call('SCARD', KEYS[2]) >= tonumber(ARGV[3]) then return -1 end; redis.call('SET', KEYS[1], ARGV[1]); redis.call('SADD', KEYS[2], ARGV[2]); return 1",
        "2",
        `${prefix}:key:${keyHash}`,
        keySet(key.userId),
        JSON.stringify(key),
        keyHash,
        String(maxKeys)
      ]);
      if (Number(result) === -1) return "limit";
      return Number(result) === 1;
    },
    async getApiKey(keyHash) {
      return parseJson(await run(["GET", `${prefix}:key:${keyHash}`]));
    },
    async listApiKeys(userId) {
      const hashes = await run(["SMEMBERS", keySet(userId)]);
      if (!Array.isArray(hashes)) throw new Error("Authentication storage returned invalid key data");
      const records = await Promise.all(hashes.map(async (hash) =>
        parseJson(await run(["GET", `${prefix}:key:${hash}`]))
      ));
      return records.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async revokeApiKey(userId, keyId) {
      const hashes = await run(["SMEMBERS", keySet(userId)]);
      if (!Array.isArray(hashes)) throw new Error("Authentication storage returned invalid key data");
      for (const hash of hashes) {
        const record = await this.getApiKey(hash);
        if (record?.id !== keyId) continue;
        const removed = await run([
          "EVAL",
          "local raw = redis.call('GET', KEYS[1]); if not raw then return 0 end; local key = cjson.decode(raw); if key.userId ~= ARGV[1] or key.id ~= ARGV[2] then return 0 end; redis.call('DEL', KEYS[1]); redis.call('SREM', KEYS[2], ARGV[3]); return 1",
          "2",
          `${prefix}:key:${hash}`,
          keySet(userId),
          userId,
          keyId,
          hash
        ]);
        return Number(removed) === 1;
      }
      return false;
    },
    async incrementUsage(ownerId, keyId, period) {
      const increment = (id) => run([
        "EVAL",
        "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], 3456000) end; return count",
        "1",
        `${prefix}:usage:${id}:${period}`
      ]);
      const [ownerTotal, keyTotal] = await Promise.all([increment(ownerId), increment(keyId)]);
      return { ownerTotal: Number(ownerTotal), keyTotal: Number(keyTotal) };
    },
    async getUsage(ownerId, keyId, period) {
      const [ownerTotal, keyTotal] = await Promise.all([
        run(["GET", `${prefix}:usage:${ownerId}:${period}`]),
        run(["GET", `${prefix}:usage:${keyId}:${period}`])
      ]);
      return {
        ownerTotal: Number(ownerTotal) || 0,
        keyTotal: Number(keyTotal) || 0
      };
    }
  };
};

const unavailableStore = {
  ready: false,
  unavailable() {
    const error = new Error("Persistent account storage is not configured");
    error.statusCode = 503;
    throw error;
  }
};

for (const method of [
  "createUser",
  "getUserByEmailHash",
  "getUser",
  "createSession",
  "getSession",
  "deleteSession",
  "deleteUserSessions",
  "updateUserPassword",
  "createApiKey",
  "getApiKey",
  "listApiKeys",
  "revokeApiKey",
  "incrementUsage",
  "getUsage"
]) {
  unavailableStore[method] = unavailableStore.unavailable;
}

export const createAuthStore = (options = {}) => {
  const urlValue = options.url ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = options.token ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (Boolean(urlValue) !== Boolean(token)) {
    throw new Error("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must both be configured");
  }
  if (!urlValue) {
    if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
      return unavailableStore;
    }
    return createMemoryAuthStore();
  }

  const url = new URL(urlValue);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("UPSTASH_REDIS_REST_URL must be a clean HTTPS URL");
  }
  const prefix = options.prefix ?? process.env.AUTH_REDIS_PREFIX ?? "wolf:auth";
  if (!/^[A-Za-z0-9:_-]{1,60}$/.test(prefix)) {
    throw new Error("AUTH_REDIS_PREFIX must contain only letters, numbers, :, _ or -");
  }

  return createUpstashAuthStore({
    url: url.toString().replace(/\/$/, ""),
    token,
    prefix,
    fetcher: options.fetcher ?? globalThis.fetch,
    timeoutMs: options.timeoutMs ?? 1500
  });
};

export const hashIdentifier = (value) =>
  createHash("sha256").update(String(value)).digest("hex");
