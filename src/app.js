import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { asyncHandler } from "./middleware/async-handler.js";
import { errorHandler } from "./middleware/error-handler.js";
import { rateLimit } from "./middleware/rate-limit.js";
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

const createOpenApiDocument = (pluginEntries) => {
  const paths = {};
  const categories = new Set();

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
        responses: {
          "200": { description: "Successful response; media routes may return non-JSON content." },
          "400": { description: "Invalid or missing parameters." },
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
      description: "OpenAPI description generated from the live plugin registry."
    },
    servers: [{ url: "/", description: "Current Wolf API host" }],
    tags: [...categories].sort().map((name) => ({ name })),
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