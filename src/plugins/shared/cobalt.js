import { safeFetch } from "../../function.js";
import { createHttpError } from "./provider.js";

const isAllowedHost = (hostname, domains) =>
  domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));

const validateSourceUrl = (value, domains) => {
  if (typeof value !== "string" || value.length > 2048) {
    throw createHttpError("Media URL must be 2048 characters or fewer");
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw createHttpError("Provide a valid absolute media URL");
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !isAllowedHost(url.hostname.toLowerCase(), domains)
  ) {
    throw createHttpError("URL must be HTTPS and belong to the supported platform");
  }
  return url.toString();
};

const validateDownloadUrl = (value) => {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw createHttpError("Cobalt returned an invalid download URL", 502);
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw createHttpError("Cobalt returned an unsafe download URL", 502);
  }
  return url.toString();
};

const getCobaltEndpoint = () => {
  const configuredUrl = process.env.COBALT_API_URL;
  if (!configuredUrl) {
    throw createHttpError("Set COBALT_API_URL to a Cobalt instance you operate or are authorized to use", 503);
  }

  let url;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw createHttpError("COBALT_API_URL must be an absolute HTTP(S) URL", 500);
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw createHttpError("COBALT_API_URL must be a clean HTTP(S) origin", 500);
  }

  url.pathname = "/";
  return url;
};

export const downloadWithCobalt = async ({
  url,
  domains,
  mode = "auto",
  quality = "720",
  audioFormat = "mp3",
  signal
}) => {
  const sourceUrl = validateSourceUrl(url, domains);
  const endpoint = getCobaltEndpoint();
  const apiKey = process.env.COBALT_API_KEY;
  let response;
  try {
    response = await safeFetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Api-Key ${apiKey}` } : {})
      },
      body: JSON.stringify({
        url: sourceUrl,
        downloadMode: mode,
        videoQuality: quality,
        audioFormat,
        filenameStyle: "pretty"
      }),
      signal
    }, 20_000);
  } catch (error) {
    if (error?.name === "AbortError" || /timed out/i.test(error?.message || "")) {
      throw error;
    }
    throw createHttpError("Configured Cobalt instance is unavailable", 502);
  }

  if (response.status === 429) {
    throw createHttpError("Configured Cobalt instance is rate-limited", 503);
  }
  if (!response.ok) {
    throw createHttpError("Configured Cobalt instance rejected the request", 502);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw createHttpError("Configured Cobalt instance returned invalid JSON", 502);
  }

  if (data.status === "error") {
    const code = typeof data.error?.code === "string" ? data.error.code : "unknown";
    throw createHttpError(`Cobalt could not process this URL (${code})`, 422);
  }
  if (data.status === "tunnel" || data.status === "redirect") {
    return {
      status: data.status,
      download_url: validateDownloadUrl(data.url),
      filename: typeof data.filename === "string" ? data.filename : null,
      source_url: sourceUrl
    };
  }
  if (data.status === "picker" && Array.isArray(data.picker)) {
    return {
      status: "picker",
      items: data.picker.map((item) => ({
        type: item.type,
        url: validateDownloadUrl(item.url),
        thumbnail_url: item.thumb ? validateDownloadUrl(item.thumb) : null
      })),
      source_url: sourceUrl
    };
  }
  if (data.status === "local-processing" && Array.isArray(data.tunnel)) {
    return {
      status: "local-processing",
      media_type: data.type,
      service: data.service,
      tunnel_urls: data.tunnel.map(validateDownloadUrl),
      output: data.output ?? null,
      note: "The returned media parts require local remuxing or transcoding."
    };
  }
  throw createHttpError("Configured Cobalt instance returned an unsupported response", 502);
};

export const createCobaltDownloader = ({
  name,
  description,
  domains,
  mode = "auto"
}) => ({
  name,
  category: "downloader",
  description,
  method: ["GET", "POST"],
  timeout: 25_000,
  params: {
    url: { type: "string", required: true },
    quality: {
      type: "string",
      enum: ["max", "4320", "2160", "1440", "1080", "720", "480", "360", "240"],
      description: "Video quality preference"
    },
    audio_format: {
      type: "string",
      enum: ["mp3", "ogg", "wav", "opus"],
      description: "Audio format for audio download routes"
    }
  },
  execute: async (_req, _res, { input, signal }) =>
    downloadWithCobalt({
      url: input.url,
      domains,
      mode,
      quality: input.quality ?? "720",
      audioFormat: input.audio_format ?? "mp3",
      signal
    })
});
