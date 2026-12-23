import assert from "node:assert/strict";
import { test } from "node:test";
import { createAuthService } from "../src/services/auth.js";
import {
  createAuthStore,
  createMemoryAuthStore,
  hashIdentifier
} from "../src/services/auth-store.js";

test("API keys are stored hashed and account usage is metered against a monthly quota", async () => {
  const store = createMemoryAuthStore();
  const service = createAuthService({
    store,
    monthlyQuota: 1,
    maxApiKeys: 1,
    now: () => Date.UTC(2026, 11, 19)
  });
  const registration = await service.register({
    email: "Developer@example.com",
    password: "A-strong-password-123"
  });
  assert.equal(registration.user.email, "developer@example.com");
  assert.equal("password" in registration.user, false);

  const created = await service.createApiKey(registration.user.id, { label: "Prod bot" });
  assert.match(created.key, /^wolf_live_/);
  assert.equal((await service.createApiKey(registration.user.id, { label: "Second bot" })).error, "key_limit");
  const persisted = await store.getApiKey(hashIdentifier(created.key));
  assert.equal(persisted.label, "Prod bot");
  assert.equal("key" in persisted, false);

  const authenticated = await service.authenticateApiKey(created.key);
  assert.equal(authenticated.userId, registration.user.id);
  assert.deepEqual(await service.recordApiKeyUsage(authenticated), {
    period: "2026-12",
    used: 1,
    keyUsed: 1,
    limit: 1,
    remaining: 0
  });
  assert.equal((await service.recordApiKeyUsage(authenticated)).used, 2);

  const sessionUser = await service.getSessionUser(registration.token);
  assert.equal(sessionUser.email, registration.user.email);
  await service.logout(registration.token);
  assert.equal(await service.getSessionUser(registration.token), null);
});

test("changing a password revokes old sessions and requires the new password", async () => {
  const service = createAuthService({ store: createMemoryAuthStore() });
  const registration = await service.register({
    email: "password-change@example.com",
    password: "A-strong-password-123"
  });
  const secondSession = await service.login({
    email: "password-change@example.com",
    password: "A-strong-password-123"
  });

  assert.equal((await service.changePassword(registration.user.id, {
    currentPassword: "incorrect-password",
    newPassword: "A-different-password-456"
  })).error, "current_password_invalid");
  assert.equal((await service.changePassword(registration.user.id, {
    currentPassword: "A-strong-password-123",
    newPassword: "short"
  })).error, "password_invalid");

  const changed = await service.changePassword(registration.user.id, {
    currentPassword: "A-strong-password-123",
    newPassword: "A-different-password-456"
  });
  assert.ok(await service.getSessionUser(changed.token));
  assert.equal(await service.getSessionUser(registration.token), null);
  assert.equal(await service.getSessionUser(secondSession.token), null);
  assert.equal((await service.login({
    email: "password-change@example.com",
    password: "A-strong-password-123"
  })).error, "credentials_invalid");
  assert.ok(await service.login({
    email: "password-change@example.com",
    password: "A-different-password-456"
  }));
});

test("Upstash account storage persists users, sessions, API keys, and usage", async () => {
  const values = new Map();
  const sets = new Map();
  const counts = new Map();
  const fetcher = async (_url, options) => {
    const command = JSON.parse(options.body);
    const [operation, script] = command;
    let result = null;

    if (operation === "EVAL" && script.includes("EXPIRE', KEYS[2]")) {
      const sessionKeySet = sets.get(command[4]) ?? new Set();
      values.set(command[3], command[5]);
      sessionKeySet.add(command[7]);
      sets.set(command[4], sessionKeySet);
      result = 1;
    } else if (operation === "EVAL" && script.includes("redis.call('SMEMBERS', KEYS[1])")) {
      const sessionKeySet = sets.get(command[3]) ?? new Set();
      result = sessionKeySet.size;
      for (const hash of sessionKeySet) values.delete(`${command[4]}${hash}`);
      sets.delete(command[3]);
    } else if (operation === "EVAL" && script.includes("user.password = cjson.decode")) {
      const user = JSON.parse(values.get(command[3]) || "null");
      if (user) {
        user.password = JSON.parse(command[4]);
        values.set(command[3], JSON.stringify(user));
        result = 1;
      } else result = 0;
    } else if (operation === "EVAL" && script.includes("EXISTS") && script.includes("SADD")) {
      const [key, userKeySet] = command.slice(3, 5);
      if (values.has(key)) result = 0;
      else if ((sets.get(userKeySet)?.size ?? 0) >= Number(command[7])) result = -1;
      else {
        values.set(key, command[5]);
        const members = sets.get(userKeySet) ?? new Set();
        members.add(command[6]);
        sets.set(userKeySet, members);
        result = 1;
      }
    } else if (operation === "EVAL" && script.includes("EXISTS")) {
      const [emailKey, userKey] = command.slice(3, 5);
      if (values.has(emailKey)) result = 0;
      else {
        values.set(emailKey, command[5]);
        values.set(userKey, command[6]);
        result = 1;
      }
    } else if (operation === "EVAL" && script.includes("local raw")) {
      const [key, userKeySet] = command.slice(3, 5);
      const record = JSON.parse(values.get(key) || "null");
      if (record?.userId === command[5] && record?.id === command[6]) {
        values.delete(key);
        sets.get(userKeySet)?.delete(command[7]);
        result = 1;
      } else result = 0;
    } else if (operation === "EVAL" && script.includes("INCR")) {
      const key = command[3];
      result = (counts.get(key) ?? 0) + 1;
      counts.set(key, result);
    } else if (operation === "GET") {
      result = values.get(command[1]) ?? null;
    } else if (operation === "SET") {
      values.set(command[1], command[2]);
      result = "OK";
    } else if (operation === "DEL") {
      result = values.delete(command[1]) ? 1 : 0;
    } else if (operation === "SMEMBERS") {
      result = [...(sets.get(command[1]) ?? [])];
    } else if (operation === "SREM") {
      result = sets.get(command[1])?.delete(command[2]) ? 1 : 0;
    }

    return new Response(JSON.stringify({ result }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  const store = createAuthStore({
    url: "https://redis.example",
    token: "test-token",
    prefix: "wolf:test-auth",
    fetcher
  });
  const service = createAuthService({
    store,
    monthlyQuota: 10,
    now: () => Date.UTC(2026, 11, 19)
  });

  const registration = await service.register({
    email: "redis-user@example.com",
    password: "A-strong-password-123"
  });
  const key = await service.createApiKey(registration.user.id, { label: "Redis bot" });
  assert.ok(await service.getSessionUser(registration.token));
  assert.equal((await service.authenticateApiKey(key.key)).label, "Redis bot");
  assert.equal((await service.recordApiKeyUsage(await service.authenticateApiKey(key.key))).used, 1);
  assert.equal((await service.listApiKeys(registration.user.id))[0].label, "Redis bot");
  assert.equal(await service.revokeApiKey(registration.user.id, key.metadata.id), true);
  assert.equal(await service.authenticateApiKey(key.key), null);
  assert.equal([...values.values()].some((value) => value === key.key), false);

  const changed = await service.changePassword(registration.user.id, {
    currentPassword: "A-strong-password-123",
    newPassword: "A-different-password-456"
  });
  assert.equal(await service.getSessionUser(registration.token), null);
  assert.ok(await service.getSessionUser(changed.token));
});

test("production account storage refuses volatile memory fallback without Redis", async () => {
  const previous = {
    vercel: process.env.VERCEL,
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN
  };
  process.env.VERCEL = "1";
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    const store = createAuthStore({ url: "", token: "" });
    assert.equal(store.ready, false);
    assert.throws(() => store.getUser("account-id"), (error) => error.statusCode === 503);
  } finally {
    if (previous.vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous.vercel;
    if (previous.url === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = previous.url;
    if (previous.token === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = previous.token;
  }
});
