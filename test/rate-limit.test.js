import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { test } from "node:test";
import { createRateLimiter } from "../src/middleware/rate-limit.js";

const startServer = async (middleware) => {
  const app = express();
  app.use(middleware);
  app.get("/", (_req, res) => res.json({ ok: true }));

  const server = app.listen(0);
  await once(server, "listening");

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve))
  };
};

test("in-memory limiter blocks over-limit requests and resets after the ban", async () => {
  let currentTime = 1_000_000;
  const service = await startServer(
    createRateLimiter({
      maxRequests: 2,
      windowMs: 1000,
      banMs: 2000,
      now: () => currentTime,
      redisUrl: null,
      redisToken: null
    })
  );

  try {
    assert.equal((await fetch(service.url)).status, 200);
    assert.equal((await fetch(service.url)).status, 200);

    const blocked = await fetch(service.url);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.headers.get("retry-after"), "2");

    currentTime += 2001;
    assert.equal((await fetch(service.url)).status, 200);
  } finally {
    await service.close();
  }
});

test("Upstash REST limiter executes an atomic Redis command", async () => {
  let command;
  const service = await startServer(
    createRateLimiter({
      maxRequests: 3,
      redisUrl: "https://redis.example",
      redisToken: "test-token",
      fetcher: async (_url, options) => {
        command = JSON.parse(options.body);
        return new Response(JSON.stringify({ result: [1, 1, 2] }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
    })
  );

  try {
    const response = await fetch(service.url);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("ratelimit-remaining"), "2");
    assert.equal(command[0], "EVAL");
    assert.equal(command[2], "2");
  } finally {
    await service.close();
  }
});

test("rate limit namespaces keep authentication attempts separate from API traffic", async () => {
  let command;
  const service = await startServer(
    createRateLimiter({
      maxRequests: 3,
      redisUrl: "https://redis.example",
      redisToken: "test-token",
      keyNamespace: "wolf:auth-ratelimit",
      fetcher: async (_url, options) => {
        command = JSON.parse(options.body);
        return new Response(JSON.stringify({ result: [1, 1, 2] }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
    })
  );

  try {
    assert.equal((await fetch(service.url)).status, 200);
    assert.match(command[3], /^wolf:auth-ratelimit:/);
    assert.match(command[4], /^wolf:auth-ratelimit:/);
  } finally {
    await service.close();
  }
});

test("Redis failure falls back to the in-memory limiter", async () => {
  const service = await startServer(
    createRateLimiter({
      maxRequests: 1,
      windowMs: 60_000,
      banMs: 60_000,
      redisUrl: "https://redis.example",
      redisToken: "test-token",
      fetcher: async () => {
        throw new Error("connection failure");
      },
      now: () => 120_000
    })
  );

  try {
    assert.equal((await fetch(service.url)).status, 200);
    assert.equal((await fetch(service.url)).status, 429);
  } finally {
    await service.close();
  }
});
