import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, test } from "node:test";
import app from "../src/app.js";
import { loadAllPlugins, plugins, resolvePluginRoute } from "../src/function.js";

let server;
let baseUrl;

before(async () => {
  await loadAllPlugins();
  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  plugins.delete("/test/signal");
  plugins.delete("/test/timeout");
  plugins.delete("/test/error");
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("legacy plugin routes are loaded and still execute", async () => {
  assert.equal(plugins.size, 18);
  assert.ok(await resolvePluginRoute("downloader", "capcut"));
  assert.ok(await resolvePluginRoute("maker", "brat"));
  assert.ok(await resolvePluginRoute("tools", "shorturl"));
  assert.ok(await resolvePluginRoute("anime", "waifu"));
  assert.ok(await resolvePluginRoute("info", "weather"));
  assert.ok(await resolvePluginRoute("tools", "hash"));
  assert.ok(await resolvePluginRoute("tools", "base64"));
  assert.ok(await resolvePluginRoute("tools", "uuid"));

  const response = await fetch(`${baseUrl}/info/ping`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, true);

  const missingInput = await fetch(`${baseUrl}/downloader/capcut`);
  assert.equal(missingInput.status, 400);
});

test("local utility endpoints hash, encode text, and generate UUIDs", async () => {
  const hashResponse = await fetch(
    `${baseUrl}/tools/hash?text=hello&algorithm=sha256`
  );
  const hashBody = await hashResponse.json();
  assert.equal(hashResponse.status, 200);
  assert.equal(
    hashBody.result.digest,
    "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
  );

  const base64Response = await fetch(
    `${baseUrl}/tools/base64?text=Hello&action=encode`
  );
  assert.equal((await base64Response.json()).result.result, "SGVsbG8=");

  const invalidBase64 = await fetch(
    `${baseUrl}/tools/base64?text=${encodeURIComponent("%%%")}&action=decode`
  );
  assert.equal(invalidBase64.status, 400);

  const uuidResponse = await fetch(`${baseUrl}/tools/uuid?count=3`);
  const uuidBody = await uuidResponse.json();
  assert.equal(uuidBody.result.uuids.length, 3);
  assert.ok(uuidBody.result.uuids.every((uuid) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid)
  ));
});

test("weather and anime integrations validate and normalize provider data", async () => {
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    if (url.hostname === "api.open-meteo.com") {
      return new Response(JSON.stringify({
        latitude: -6.2,
        longitude: 106.8,
        timezone: "Asia/Jakarta",
        current: {
          time: "2026-12-19T12:00",
          temperature_2m: 30.1,
          weather_code: 1
        },
        current_units: {
          temperature_2m: "°C",
          weather_code: "wmo code"
        }
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.waifu.pics") {
      return new Response(JSON.stringify({
        url: "https://i.waifu.pics/example.webp"
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    return nativeFetch(input, options);
  };

  try {
    const weatherUrl = new URL(`${baseUrl}/info/weather`);
    weatherUrl.searchParams.set("latitude", "-6.2");
    weatherUrl.searchParams.set("longitude", "106.8");
    const weatherResponse = await nativeFetch(weatherUrl);
    const weatherBody = await weatherResponse.json();
    assert.equal(weatherResponse.status, 200);
    assert.equal(weatherBody.result.current.temperature_2m, 30.1);
    assert.equal(weatherBody.result.attribution.name, "Open-Meteo");

    const animeResponse = await nativeFetch(`${baseUrl}/anime/waifu`);
    const animeBody = await animeResponse.json();
    assert.equal(animeResponse.status, 200);
    assert.equal(animeBody.result.image_url, "https://i.waifu.pics/example.webp");
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("Brat maker returns escaped SVG without an external provider", async () => {
  const response = await fetch(
    `${baseUrl}/maker/brat?text=${encodeURIComponent("<script>& hello")}`
  );
  const svg = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /image\/svg\+xml/);
  assert.match(svg, /&lt;script&gt;&amp;/);
  assert.match(svg, />hello<\/tspan>/);
  assert.doesNotMatch(svg, /<script>/);
});

test("shorturl validates input and accepts a valid provider response", async () => {
  const invalid = await fetch(`${baseUrl}/tools/shorturl?url=file%3A%2F%2F%2Fetc%2Fpasswd`);
  assert.equal(invalid.status, 400);

  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    if (String(input).startsWith("https://tinyurl.com/api-create.php")) {
      return new Response("https://tinyurl.com/abc123", {
        status: 200,
        headers: { "Content-Type": "text/plain" }
      });
    }
    return nativeFetch(input, options);
  };

  try {
    const url = new URL(`${baseUrl}/tools/shorturl`);
    url.searchParams.set("url", "https://example.com/a?b=c");
    const response = await nativeFetch(url);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.result.short_url, "https://tinyurl.com/abc123");
    assert.equal(body.result.original_url, "https://example.com/a?b=c");
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("normal plugin execution receives a live signal", async () => {
  plugins.set("/test/signal", {
    path: "/test/signal",
    method: ["GET"],
    params: {},
    timeout: 500,
    run: async (_req, _res, { signal }) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { aborted: signal.aborted };
    }
  });

  const response = await fetch(`${baseUrl}/test/signal`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.result.aborted, false);
});

test("unhandled plugin errors reach the central error handler", async () => {
  plugins.set("/test/error", {
    path: "/test/error",
    method: ["GET"],
    params: {},
    run: async () => {
      throw new Error("private diagnostic detail");
    }
  });

  const response = await fetch(`${baseUrl}/test/error`);
  const body = await response.json();
  assert.equal(response.status, 500);
  assert.equal(body.message, "Internal Server Error");
  assert.doesNotMatch(JSON.stringify(body), /private diagnostic detail/);
});

test("plugin execution timeout returns 504", async () => {
  plugins.set("/test/timeout", {
    path: "/test/timeout",
    method: ["GET"],
    params: {},
    timeout: 25,
    run: async () => new Promise((resolve) => setTimeout(() => resolve("late"), 100))
  });

  const response = await fetch(`${baseUrl}/test/timeout`);
  const body = await response.json();
  assert.equal(response.status, 504);
  assert.match(body.message, /timed out/i);
});
