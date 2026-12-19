import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { asyncHandler } from "./middleware/async-handler.js";
import { errorHandler } from "./middleware/error-handler.js";
import { createRateLimiter, rateLimit } from "./middleware/rate-limit.js";
import { authService } from "./services/auth.js";
import {
  plugins,
  ensurePluginsLoaded,
  loadAllPlugins,
  resolvePluginRoute,
  sendSuccess,
  sendError,
  extractAndValidateInput,
  buildCacheKey,
  getCache,
  setCache,
  createCombinedSignal
} from "./function.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const AUTH_SESSION_COOKIE = "wolf_session";
const AUTH_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const authRateLimit = createRateLimiter({
  maxRequests: 8,
  windowMs: 15 * 60 * 1000,
  banMs: 15 * 60 * 1000,
  keyNamespace: "wolf:auth-ratelimit"
});

const sessionTokenFromRequest = (req) => {
  const cookie = req.headers.cookie?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${AUTH_SESSION_COOKIE}=`));
  return cookie?.slice(AUTH_SESSION_COOKIE.length + 1) || null;
};

const setSessionCookie = (res, token) => {
  const secure = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  res.setHeader("Set-Cookie", `${AUTH_SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${AUTH_SESSION_TTL_SECONDS}${secure ? "; Secure" : ""}`);
};

const clearSessionCookie = (res) => {
  const secure = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  res.setHeader("Set-Cookie", `${AUTH_SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}`);
};

const requireAuthStore = (res) => {
  if (authService.ready) return true;
  sendError(res, "Account storage is unavailable. Configure persistent Upstash Redis storage.", 503);
  return false;
};

const requireSessionUser = async (req, res) => {
  if (!requireAuthStore(res)) return null;
  const user = await authService.getSessionUser(sessionTokenFromRequest(req));
  if (!user) {
    sendError(res, "Authentication required", 401);
    return null;
  }
  return user;
};

const openApiSchema = (config = {}) => {
  const rule = typeof config === "object" && config !== null ? config : {};
  const schema = {
    type: {
      string: "string",
      number: "number",
      boolean: "boolean"
    }[rule.type] || "string"
  };
  if (Array.isArray(rule.enum)) schema.enum = rule.enum;
  if (typeof rule.min === "number" && schema.type === "number") schema.minimum = rule.min;
  if (typeof rule.max === "number" && schema.type === "number") schema.maximum = rule.max;
  if (rule.default !== undefined) schema.default = rule.default;
  if (typeof rule.description === "string" && rule.description.trim()) {
    schema.description = rule.description.trim();
  }
  return schema;
};

const sessionSecurity = [{ SessionCookie: [] }];
const apiKeySecurity = [{ ApiKeyHeader: [] }];
const systemPaths = {
  "/api/endpoints": {
    get: {
      tags: ["system"],
      summary: "List every plugin endpoint grouped by category",
      responses: { "200": { description: "Endpoint catalog with descriptions and input parameters." } }
    }
  },
  "/api/features/check": {
    get: {
      tags: ["system"],
      summary: "Search the catalog for a capability",
      parameters: [{
        name: "feature",
        in: "query",
        required: true,
        schema: { type: "string", minLength: 2, maxLength: 100 }
      }],
      responses: {
        "200": { description: "Availability and matching routes." },
        "400": { description: "Missing or invalid feature query." }
      }
    }
  },
  "/api/openapi.json": {
    get: {
      tags: ["system"],
      summary: "Download the live OpenAPI document",
      responses: { "200": { description: "OpenAPI 3.1 document." } }
    }
  },
  "/api/plans": {
    get: {
      tags: ["accounts"],
      summary: "List available API access limits",
      responses: { "200": { description: "Free plan limits and billing availability." } }
    }
  },
  "/api/auth/register": {
    post: {
      tags: ["accounts"],
      summary: "Create a developer account",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "password"],
              properties: {
                email: { type: "string", format: "email" },
                password: { type: "string", minLength: 12, maxLength: 128 }
              }
            }
          }
        }
      },
      responses: {
        "201": { description: "Account created; an HttpOnly session cookie is set." },
        "409": { description: "Email address is already registered." }
      }
    }
  },
  "/api/auth/login": {
    post: {
      tags: ["accounts"],
      summary: "Start a developer session",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "password"],
              properties: {
                email: { type: "string", format: "email" },
                password: { type: "string", minLength: 1, maxLength: 128 }
              }
            }
          }
        }
      },
      responses: { "200": { description: "Authenticated; an HttpOnly session cookie is set." } }
    }
  },
  "/api/auth/change-password": {
    post: {
      tags: ["accounts"],
      security: sessionSecurity,
      summary: "Change the current account password and revoke existing sessions",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["currentPassword", "newPassword"],
              properties: {
                currentPassword: { type: "string", minLength: 1, maxLength: 128 },
                newPassword: { type: "string", minLength: 12, maxLength: 128 }
              }
            }
          }
        }
      },
      responses: {
        "200": { description: "Password changed; other sessions are revoked and the current session is renewed." },
        "401": { description: "Current password is incorrect or the session is missing." },
        "400": { description: "New password does not meet requirements." }
      }
    }
  },
  "/api/auth/logout": {
    post: {
      tags: ["accounts"],
      security: sessionSecurity,
      summary: "End the current developer session",
      responses: { "200": { description: "Session revoked and cookie cleared." } }
    }
  },
  "/api/auth/me": {
    get: {
      tags: ["accounts"],
      security: sessionSecurity,
      summary: "Get the current developer account",
      responses: { "200": { description: "Account profile without password data." } }
    }
  },
  "/api/keys": {
    get: {
      tags: ["accounts"],
      security: sessionSecurity,
      summary: "List API key metadata",
      responses: { "200": { description: "Key metadata; secret values are never returned." } }
    },
    post: {
      tags: ["accounts"],
      security: sessionSecurity,
      summary: "Create an API key shown once",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["label"],
              properties: {
                label: { type: "string", minLength: 2, maxLength: 40 },
                expiresInDays: { type: "integer", minimum: 1, maximum: 365 }
              }
            }
          }
        }
      },
      responses: { "201": { description: "Secret key returned once with safe metadata." } }
    }
  },
  "/api/keys/{id}": {
    delete: {
      tags: ["accounts"],
      security: sessionSecurity,
      summary: "Revoke one API key",
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: { "200": { description: "Key revoked." }, "404": { description: "Key not found for this account." } }
    }
  },
  "/api/usage": {
    get: {
      tags: ["accounts"],
      security: sessionSecurity,
      summary: "Get current-month API usage",
      responses: { "200": { description: "Account quota usage and per-key totals." } }
    }
  }
};

const createOpenApiDocument = (pluginEntries) => {
  const paths = { ...systemPaths };
  const categories = new Set(["accounts", "system"]);

  for (const [routePath, plugin] of pluginEntries) {
    const category = plugin.category || "general";
    categories.add(category);
    paths[routePath] ||= {};

    for (const method of plugin.method || ["GET"]) {
      const methodName = method.toLowerCase();
      const params = Object.entries(plugin.params || {});
      const operation = {
        tags: [category],
        operationId: `${category}_${plugin.name}_${methodName}`.replace(/[^a-zA-Z0-9_]/g, "_"),
        summary: plugin.description || `${method} ${routePath}`,
        security: process.env.REQUIRE_API_KEY === "true"
          ? apiKeySecurity
          : [...apiKeySecurity, {}],
        responses: {
          "200": { description: "Successful response; media routes may return non-JSON content." },
          "400": { description: "Invalid or missing parameters." },
          "401": { description: "A valid API key is required when key enforcement is enabled." },
          "429": { description: "Rate limit exceeded; retry after the Retry-After interval." },
          default: { description: "Request failed; inspect the JSON error response." }
        }
      };

      if (method === "GET") {
        operation.parameters = params.map(([name, config]) => ({
          name,
          in: "query",
          required: Boolean(config?.required),
          schema: openApiSchema(config)
        }));
      } else if (params.length > 0) {
        const properties = Object.fromEntries(params.map(([name, config]) => [
          name,
          openApiSchema(config)
        ]));
        const required = params.filter(([, config]) => Boolean(config?.required)).map(([name]) => name);
        operation.requestBody = {
          required: required.length > 0,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties,
                ...(required.length > 0 ? { required } : {})
              }
            }
          }
        };
      }

      paths[routePath][methodName] = operation;
    }
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Wolf API",
      version: "2.0.0",
      description: "Live plugin routes plus built-in account, API key, and usage endpoints."
    },
    servers: [{ url: "/", description: "Current Wolf API host" }],
    tags: [...categories].sort().map((name) => ({ name })),
    components: {
      securitySchemes: {
        ApiKeyHeader: { type: "apiKey", in: "header", name: "x-api-key" },
        SessionCookie: { type: "apiKey", in: "cookie", name: AUTH_SESSION_COOKIE }
      }
    },
    paths
  };
};

app.disable("x-powered-by");
app.set("json spaces", 2);

if (process.env.TRUST_PROXY_HOPS !== undefined) {
  const proxyHops = Number(process.env.TRUST_PROXY_HOPS);
  if (!Number.isSafeInteger(proxyHops) || proxyHops < 0) {
    throw new Error("TRUST_PROXY_HOPS must be a non-negative integer");
  }
  app.set("trust proxy", proxyHops);
} else if (process.env.VERCEL === "1") {
  app.set("trust proxy", 1);
}

app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

app.use(
  express.static(path.resolve(__dirname, "../public"), {
    maxAge: "1h",
    etag: true
  })
);

app.use(
  "/media",
  express.static(path.resolve(__dirname, "media"), {
    maxAge: "1d",
    etag: true
  })
);

app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  res.json = (payload) => {
    const rawBody = JSON.stringify(payload, null, 2);
    res.setHeader("Content-Type", "application/json; charset=utf-8");

    const acceptEncoding = req.headers["accept-encoding"] || "";
    if (rawBody.length > 1024 && acceptEncoding.includes("gzip") && !res.getHeader("Content-Encoding")) {
      try {
        const compressed = zlib.gzipSync(Buffer.from(rawBody, "utf-8"));
        res.setHeader("Content-Encoding", "gzip");
        res.setHeader("Content-Length", String(compressed.length));
        return res.end(compressed);
      } catch {}
    }

    return res.send(rawBody);
  };

  next();
});

app.use(rateLimit);

app.use(asyncHandler(async (req, res, next) => {
  if (plugins.size === 0) {
    await ensurePluginsLoaded();
  }
  next();
}));

app.use(asyncHandler(async (req, res, next) => {
  const authorization = req.get("authorization") || "";
  const bearerKey = /^Bearer\s+(wolf_live_[A-Za-z0-9_-]+)$/i.exec(authorization)?.[1];
  const presentedKey = req.get("x-api-key") || bearerKey;
  if (!presentedKey) return next();
  if (!authService.ready) {
    return sendError(res, "API key storage is unavailable. Configure persistent Upstash Redis storage.", 503);
  }

  const apiKey = await authService.authenticateApiKey(presentedKey);
  if (!apiKey) return sendError(res, "Invalid or expired API key", 401);
  req.apiKey = apiKey;
  return next();
}));

app.post("/api/auth/register", authRateLimit, asyncHandler(async (req, res) => {
  if (!requireAuthStore(res)) return;
  const result = await authService.register({
    email: req.body?.email,
    password: req.body?.password
  });
  if (result.error === "email_invalid") return sendError(res, "A valid email address is required", 400);
  if (result.error === "password_invalid") return sendError(res, "Password must be 12 to 128 characters", 400);
  if (result.error === "email_taken") return sendError(res, "An account with this email already exists", 409);

  setSessionCookie(res, result.token);
  return sendSuccess(res, { user: result.user, expiresAt: result.expiresAt }, 201);
}));

app.post("/api/auth/login", authRateLimit, asyncHandler(async (req, res) => {
  if (!requireAuthStore(res)) return;
  const result = await authService.login({
    email: req.body?.email,
    password: req.body?.password
  });
  if (result.error) return sendError(res, "Invalid email or password", 401);

  setSessionCookie(res, result.token);
  return sendSuccess(res, { user: result.user, expiresAt: result.expiresAt });
}));

app.post("/api/auth/change-password", authRateLimit, asyncHandler(async (req, res) => {
  const user = await requireSessionUser(req, res);
  if (!user) return;
  const result = await authService.changePassword(user.id, {
    currentPassword: req.body?.currentPassword,
    newPassword: req.body?.newPassword
  });
  if (result.error === "current_password_invalid") {
    return sendError(res, "Current password is incorrect", 401);
  }
  if (result.error === "password_invalid") {
    return sendError(res, "New password must be 12 to 128 characters", 400);
  }
  if (result.error === "password_unchanged") {
    return sendError(res, "New password must differ from the current password", 400);
  }
  if (result.error) return sendError(res, "Could not change password", 500);

  setSessionCookie(res, result.token);
  return sendSuccess(res, { changed: true, expiresAt: result.expiresAt });
}));

app.post("/api/auth/logout", asyncHandler(async (req, res) => {
  if (!requireAuthStore(res)) return;
  await authService.logout(sessionTokenFromRequest(req));
  clearSessionCookie(res);
  return sendSuccess(res, { loggedOut: true });
}));

app.get("/api/auth/me", asyncHandler(async (req, res) => {
  const user = await requireSessionUser(req, res);
  if (!user) return;
  return sendSuccess(res, { user });
}));

app.get("/api/plans", (_req, res) => sendSuccess(res, {
  plans: [{
    id: "free",
    monthlyRequests: authService.monthlyQuota,
    maxApiKeys: authService.maxApiKeys,
    apiKeyRequired: process.env.REQUIRE_API_KEY === "true",
    billingEnabled: false
  }]
}));

app.get("/api/keys", asyncHandler(async (req, res) => {
  const user = await requireSessionUser(req, res);
  if (!user) return;
  const keys = await authService.listApiKeys(user.id);
  return sendSuccess(res, { keys });
}));

app.post("/api/keys", asyncHandler(async (req, res) => {
  const user = await requireSessionUser(req, res);
  if (!user) return;
  const result = await authService.createApiKey(user.id, {
    label: req.body?.label,
    expiresInDays: req.body?.expiresInDays
  });
  if (result.error === "label_invalid") return sendError(res, "Key label must be 2 to 40 characters", 400);
  if (result.error === "expiry_invalid") return sendError(res, "expiresInDays must be between 1 and 365", 400);
  if (result.error === "key_limit") return sendError(res, `An account can have at most ${authService.maxApiKeys} API keys`, 409);
  if (result.error) return sendError(res, "Could not create API key", 500);
  return sendSuccess(res, {
    key: result.key,
    metadata: result.metadata,
    warning: "This key is shown once. Copy it now and store it securely."
  }, 201);
}));

app.delete("/api/keys/:id", asyncHandler(async (req, res) => {
  const user = await requireSessionUser(req, res);
  if (!user) return;
  const revoked = await authService.revokeApiKey(user.id, req.params.id);
  if (!revoked) return sendError(res, "API key not found", 404);
  return sendSuccess(res, { revoked: true });
}));

app.get("/api/usage", asyncHandler(async (req, res) => {
  const user = await requireSessionUser(req, res);
  if (!user) return;
  const usage = await authService.getUsage(user.id);
  if (!usage) return sendError(res, "Account not found", 404);
  return sendSuccess(res, { usage });
}));

app.get("/api/endpoints", asyncHandler(async (req, res) => {
  await loadAllPlugins();
  const grouped = {};
  let totalEndpoints = 0;

  const sortedEntries = [...plugins.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  for (const [routePath, item] of sortedEntries) {
    const category = item.category || "general";
    if (!grouped[category]) {
      grouped[category] = [];
    }

    grouped[category].push({
      name: item.name,
      category: item.category,
      categories: item.categories,
      endpoint: routePath,
      method: item.method,
      description: item.description,
      params: item.params
    });

    totalEndpoints++;
  }

  return sendSuccess(res, {
    total: totalEndpoints,
    endpoints: grouped
  });
}));

app.get("/api/features/check", asyncHandler(async (req, res) => {
  await loadAllPlugins();
  const { input, error } = extractAndValidateInput({
    feature: {
      type: "string",
      required: true,
      description: "Feature name or capability to search for"
    }
  }, req);
  if (error) {
    return sendError(res, error, 400);
  }

  const query = input.feature.trim();
  if (query.length < 2 || query.length > 100) {
    return sendError(res, "Parameter 'feature' harus terdiri dari 2 sampai 100 karakter", 400);
  }

  const tokens = query.toLocaleLowerCase("en-US").split(/\s+/);
  const matches = [...plugins.entries()]
    .map(([endpoint, plugin]) => ({
      name: plugin.name,
      category: plugin.category,
      categories: plugin.categories,
      endpoint,
      method: plugin.method,
      description: plugin.description,
      params: plugin.params
    }))
    .filter((plugin) => {
      const searchableText = [
        plugin.name,
        plugin.category,
        plugin.endpoint,
        plugin.description
      ].join(" ").toLocaleLowerCase("en-US");
      return tokens.every((token) => searchableText.includes(token));
    })
    .sort((a, b) => a.endpoint.localeCompare(b.endpoint));

  return sendSuccess(res, {
    query,
    available: matches.length > 0,
    matchCount: matches.length,
    catalogTotal: plugins.size,
    matches
  });
}));

app.get("/api/openapi.json", asyncHandler(async (_req, res) => {
  await loadAllPlugins();
  const sortedEntries = [...plugins.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return res.json(createOpenApiDocument(sortedEntries));
}));

app.get("/tools/ping", (req, res, next) => {
  if (plugins.has("/tools/ping")) {
    return next();
  }
  return sendSuccess(res, {
    status: "online",
    runtime: typeof Bun !== "undefined" ? `Bun v${Bun.version}` : `Node ${process.version}`,
    uptime: Math.floor(process.uptime()),
    timestamp: Date.now()
  });
});

app.all("/:category/:plugin(*)", asyncHandler(async (req, res, next) => {
  const target = await resolvePluginRoute(req.params.category, req.params.plugin);

  if (!target) {
    const attemptedPath = `/${req.params.category}/${req.params.plugin}`.toLowerCase();
    return sendError(res, `Endpoint '${attemptedPath}' tidak ditemukan`, 404);
  }

  if (!target.method.includes(req.method.toUpperCase())) {
    return sendError(res, `Method ${req.method} tidak diizinkan pada endpoint ini`, 405);
  }

  if (process.env.REQUIRE_API_KEY === "true" && !req.apiKey) {
    return sendError(res, "A valid API key is required", 401);
  }

  if (req.apiKey) {
    const usage = await authService.recordApiKeyUsage(req.apiKey);
    const nextMonth = new Date(`${usage.period}-01T00:00:00.000Z`);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    res.setHeader("X-API-Quota-Limit", String(usage.limit));
    res.setHeader("X-API-Quota-Remaining", String(usage.remaining));
    res.setHeader("X-API-Quota-Reset", String(Math.floor(nextMonth.getTime() / 1000)));
    if (usage.used > usage.limit) {
      return sendError(res, "Monthly API key quota exceeded", 429);
    }
  }

  const { input, error } = extractAndValidateInput(target.params, req);
  if (error) {
    return sendError(res, error, 400);
  }

  req.input = input;

  const isCacheable = Boolean(target.cache && req.method === "GET");
  const cacheKey = isCacheable ? buildCacheKey(target.path, input) : null;

  if (isCacheable && cacheKey) {
    const cachedData = getCache(cacheKey);
    if (cachedData !== null) {
      return sendSuccess(res, cachedData);
    }
  }

  const clientDisconnectController = new AbortController();
  const onClientClose = () => {
    if (!res.writableEnded) {
      clientDisconnectController.abort(new Error("Client closed connection"));
    }
  };
  res.on("close", onClientClose);

  const timeoutMs = target.timeout || 30000;
  const { signal, cleanup } = createCombinedSignal(
    timeoutMs,
    clientDisconnectController.signal
  );
  let timeoutHandle;

  try {
    const context = {
      input,
      query: req.query || {},
      body: req.body || {},
      params: req.params || {},
      signal
    };

    const execution = Promise.resolve(target.run(req, res, context));
    const timeout = new Promise((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error(`Request execution timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });
    const result = await Promise.race([execution, timeout]);

    if (!res.headersSent && result !== undefined) {
      if (isCacheable && cacheKey) {
        setCache(cacheKey, result, target.cache);
      }
      return sendSuccess(res, result);
    }
  } finally {
    clearTimeout(timeoutHandle);
    cleanup();
    res.off("close", onClientClose);
  }
}));

app.use((req, res) => {
  return sendError(res, "Endpoint not found", 404);
});

app.use(errorHandler);

export default app;