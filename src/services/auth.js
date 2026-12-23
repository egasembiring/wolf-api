import { randomBytes, randomUUID, scrypt as callbackScrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { createAuthStore, hashIdentifier } from "./auth-store.js";

const scrypt = promisify(callbackScrypt);
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_MONTHLY_QUOTA = 10_000;
const DEFAULT_MAX_API_KEYS = 10;

const hashPassword = async (password) => {
  const salt = randomBytes(16);
  const derivedKey = await scrypt(password, salt, 64);
  return {
    salt: salt.toString("base64url"),
    derivedKey: Buffer.from(derivedKey).toString("base64url")
  };
};

const verifyPassword = async (password, stored) => {
  try {
    const expected = Buffer.from(stored.derivedKey, "base64url");
    const actual = Buffer.from(await scrypt(password, Buffer.from(stored.salt, "base64url"), expected.length));
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
};

const publicUser = ({ id, email, createdAt, plan, monthlyQuota }) => ({
  id,
  email,
  createdAt,
  plan,
  monthlyQuota
});

export const createAuthService = (options = {}) => {
  const store = options.store ?? createAuthStore(options.storeOptions);
  const now = options.now ?? Date.now;
  const monthlyQuota = options.monthlyQuota ?? Number(process.env.API_FREE_MONTHLY_QUOTA ?? DEFAULT_MONTHLY_QUOTA);
  const maxApiKeys = options.maxApiKeys ?? DEFAULT_MAX_API_KEYS;

  if (!Number.isSafeInteger(monthlyQuota) || monthlyQuota <= 0) {
    throw new Error("API_FREE_MONTHLY_QUOTA must be a positive integer");
  }
  if (!Number.isSafeInteger(maxApiKeys) || maxApiKeys <= 0) {
    throw new Error("maxApiKeys must be a positive integer");
  }

  const createSession = async (user) => {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = now() + SESSION_TTL_MS;
    await store.createSession(hashIdentifier(token), user.id, expiresAt, now());
    return { token, expiresAt };
  };

  return {
    get ready() {
      return store.ready;
    },
    get monthlyQuota() {
      return monthlyQuota;
    },
    get maxApiKeys() {
      return maxApiKeys;
    },
    async register({ email, password }) {
      if (typeof email !== "string" || email.trim().length > 254) {
        return { error: "email_invalid" };
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return { error: "email_invalid" };
      }
      if (typeof password !== "string" || password.length < 12 || password.length > 128) {
        return { error: "password_invalid" };
      }

      const user = {
        id: randomUUID(),
        email: normalizedEmail,
        createdAt: new Date(now()).toISOString(),
        plan: "free",
        monthlyQuota,
        password: await hashPassword(password)
      };
      const created = await store.createUser(hashIdentifier(normalizedEmail), user);
      if (!created) return { error: "email_taken" };
      const session = await createSession(user);
      return { user: publicUser(user), ...session };
    },
    async login({ email, password }) {
      if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        email.length > 254 ||
        password.length === 0 ||
        password.length > 128
      ) {
        return { error: "credentials_invalid" };
      }
      const normalizedEmail = email.trim().toLowerCase();
      const user = await store.getUserByEmailHash(hashIdentifier(normalizedEmail));
      if (!user) {
        await scrypt(password, Buffer.alloc(16), 64);
        return { error: "credentials_invalid" };
      }
      if (!(await verifyPassword(password, user.password))) {
        return { error: "credentials_invalid" };
      }
      const session = await createSession(user);
      return { user: publicUser(user), ...session };
    },
    async changePassword(userId, { currentPassword, newPassword }) {
      if (
        typeof currentPassword !== "string" ||
        currentPassword.length === 0 ||
        currentPassword.length > 128
      ) {
        return { error: "current_password_invalid" };
      }
      if (typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 128) {
        return { error: "password_invalid" };
      }

      const user = await store.getUser(userId);
      if (!user) return { error: "user_not_found" };
      if (!(await verifyPassword(currentPassword, user.password))) {
        return { error: "current_password_invalid" };
      }
      if (await verifyPassword(newPassword, user.password)) {
        return { error: "password_unchanged" };
      }

      const password = await hashPassword(newPassword);
      if (!(await store.updateUserPassword(userId, password))) {
        return { error: "user_not_found" };
      }
      await store.deleteUserSessions(userId);
      return createSession({ ...user, password });
    },
    async getSessionUser(token) {
      if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
      const userId = await store.getSession(hashIdentifier(token), now());
      if (!userId) return null;
      const user = await store.getUser(userId);
      return user ? publicUser(user) : null;
    },
    async logout(token) {
      if (typeof token === "string" && /^[A-Za-z0-9_-]{40,60}$/.test(token)) {
        await store.deleteSession(hashIdentifier(token));
      }
    },
    async createApiKey(userId, { label, expiresInDays }) {
      if (typeof label !== "string" || label.trim().length < 2 || label.trim().length > 40) {
        return { error: "label_invalid" };
      }
      const days = expiresInDays === undefined ? null : Number(expiresInDays);
      if (days !== null && (!Number.isSafeInteger(days) || days < 1 || days > 365)) {
        return { error: "expiry_invalid" };
      }

      const user = await store.getUser(userId);
      if (!user) return { error: "user_not_found" };

      const token = `wolf_live_${randomBytes(32).toString("base64url")}`;
      const keyHash = hashIdentifier(token);
      const key = {
        id: randomUUID(),
        userId,
        label: label.trim(),
        prefix: token.slice(0, 20),
        createdAt: new Date(now()).toISOString(),
        expiresAt: days === null ? null : new Date(now() + days * 24 * 60 * 60 * 1000).toISOString()
      };
      const created = await store.createApiKey(keyHash, key, maxApiKeys);
      if (created === "limit") return { error: "key_limit" };
      if (!created) return { error: "key_collision" };
      return {
        key: token,
        metadata: {
          id: key.id,
          label: key.label,
          prefix: key.prefix,
          createdAt: key.createdAt,
          expiresAt: key.expiresAt
        }
      };
    },
    async listApiKeys(userId) {
      const keys = await store.listApiKeys(userId);
      return keys.map(({ id, label, prefix, createdAt, expiresAt }) => ({
        id,
        label,
        prefix,
        createdAt,
        expiresAt
      }));
    },
    async revokeApiKey(userId, keyId) {
      return store.revokeApiKey(userId, keyId);
    },
    async authenticateApiKey(token) {
      if (typeof token !== "string" || !/^wolf_live_[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
      const key = await store.getApiKey(hashIdentifier(token));
      if (!key || (key.expiresAt && Date.parse(key.expiresAt) <= now())) return null;
      const user = await store.getUser(key.userId);
      if (!user) return null;
      return { ...key, monthlyQuota: user.monthlyQuota, plan: user.plan };
    },
    async recordApiKeyUsage(key) {
      const period = new Date(now()).toISOString().slice(0, 7);
      const usage = await store.incrementUsage(key.userId, key.id, period);
      return {
        period,
        used: usage.ownerTotal,
        keyUsed: usage.keyTotal,
        limit: key.monthlyQuota,
        remaining: Math.max(0, key.monthlyQuota - usage.ownerTotal)
      };
    },
    async getUsage(userId) {
      const user = await store.getUser(userId);
      if (!user) return null;
      const period = new Date(now()).toISOString().slice(0, 7);
      const keys = await store.listApiKeys(userId);
      const perKey = await Promise.all(keys.map(async (key) => ({
        id: key.id,
        label: key.label,
        prefix: key.prefix,
        ...(await store.getUsage(userId, key.id, period))
      })));
      const used = (await store.getUsage(userId, "account", period)).ownerTotal;
      return {
        period,
        plan: user.plan,
        used,
        limit: user.monthlyQuota,
        remaining: Math.max(0, user.monthlyQuota - used),
        keys: perKey.map(({ ownerTotal, keyTotal, ...key }) => ({
          ...key,
          used: keyTotal
        }))
      };
    }
  };
};

export const authService = createAuthService();
