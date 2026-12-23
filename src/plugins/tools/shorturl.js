import { safeFetch } from "../../function.js";

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const readBoundedText = async (response, maxBytes, signal) => {
  if (!response.body) {
    throw createHttpError("Short URL provider returned an empty response", 502);
  }
  if (signal?.aborted) {
    throw signal.reason || new Error("Request aborted");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let byteLength = 0;
  let text = "";
  const onAbort = () => {
    void reader.cancel(signal.reason).catch(() => {});
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > maxBytes) {
        await reader.cancel().catch(() => {});
        throw createHttpError("Short URL provider returned an oversized response", 502);
      }
      text += decoder.decode(value, { stream: true });
    }
    if (signal?.aborted) {
      throw signal.reason || new Error("Request aborted");
    }
    return text + decoder.decode();
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
};

export default {
  name: "shorturl",
  category: "tools",
  description: "Create a TinyURL short link",
  method: ["GET"],
  timeout: 15000,
  params: {
    url: {
      type: "string",
      required: true,
      description: "HTTP or HTTPS URL to shorten"
    }
  },
  execute: async (_req, _res, { input, signal }) => {
    if (input.url.length > 2048) {
      throw createHttpError("Parameter 'url' must be 2048 characters or fewer", 400);
    }

    let targetUrl;
    try {
      targetUrl = new URL(input.url);
    } catch {
      throw createHttpError("Parameter 'url' must be a valid HTTP or HTTPS URL", 400);
    }

    if (
      !["http:", "https:"].includes(targetUrl.protocol) ||
      targetUrl.username ||
      targetUrl.password
    ) {
      throw createHttpError("Parameter 'url' must be a valid HTTP or HTTPS URL", 400);
    }

    const apiUrl = new URL("https://tinyurl.com/api-create.php");
    apiUrl.searchParams.set("url", targetUrl.toString());

    let response;
    try {
      response = await safeFetch(
        apiUrl,
        { signal, redirect: "error", headers: { Accept: "text/plain" } },
        10_000
      );
    } catch (error) {
      if (error?.name === "AbortError" || /timed out/i.test(error?.message || "")) {
        throw error;
      }
      throw createHttpError("Short URL provider is unavailable", 502);
    }
    if (!response.ok) {
      throw createHttpError("Short URL provider is unavailable", 502);
    }

    let shortUrlText;
    try {
      shortUrlText = (await readBoundedText(response, 4096, signal)).trim();
    } catch (error) {
      if (
        error?.statusCode ||
        error?.name === "AbortError" ||
        /timed out/i.test(error?.message || "")
      ) {
        throw error;
      }
      throw createHttpError("Short URL provider is unavailable", 502);
    }
    let shortUrl;
    try {
      shortUrl = new URL(shortUrlText);
    } catch {
      throw createHttpError("Short URL provider returned an invalid link", 502);
    }

    if (shortUrl.hostname !== "tinyurl.com" || shortUrl.protocol !== "https:") {
      throw createHttpError("Short URL provider returned an invalid link", 502);
    }

    return {
      original_url: targetUrl.toString(),
      short_url: shortUrl.toString()
    };
  }
};
