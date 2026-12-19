import { fetchJson, createHttpError } from "../shared/provider.js";

const API_URL = "https://api.soundoftext.com";
const AUDIO_HOST = "soundoftext.nyc3.digitaloceanspaces.com";
const pollingDelays = [500, 1000, 2000, 4000, 4000, 4000];

const wait = (milliseconds, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) {
    reject(signal.reason || new Error("Request aborted"));
    return;
  }

  const timer = setTimeout(() => {
    signal?.removeEventListener("abort", onAbort);
    resolve();
  }, milliseconds);
  const onAbort = () => {
    clearTimeout(timer);
    reject(signal.reason || new Error("Request aborted"));
  };
  signal?.addEventListener("abort", onAbort, { once: true });
});

export default {
  name: "tts",
  category: "tools",
  description: "Convert short text into an MP3 using a selected Sound of Text voice.",
  method: ["GET", "POST"],
  timeout: 30_000,
  params: {
    text: { type: "string", required: true, description: "Text to speak (up to 500 characters)" },
    voice: { type: "string", default: "en-US", description: "Language voice code, such as en-US or id-ID" }
  },
  execute: async (_req, _res, { input, signal }) => {
    const text = input.text.trim();
    const voice = input.voice.trim();
    if (!text) throw createHttpError("Text cannot be empty");
    if ([...text].length > 500) throw createHttpError("Text must be 500 characters or fewer");
    if (!/^[a-z]{2,3}(?:-[A-Z]{2,3})?$/.test(voice)) {
      throw createHttpError("Voice must be a language code such as en-US or id-ID");
    }

    const created = await fetchJson(`${API_URL}/sounds`, {
      method: "POST",
      body: JSON.stringify({ engine: "Google", data: { text, voice } }),
      headers: { "Content-Type": "application/json" },
      signal,
      source: "Sound of Text"
    });
    if (!created?.success || typeof created.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(created.id)) {
      throw createHttpError("Sound of Text could not create the audio", 502);
    }

    const statusUrl = `${API_URL}/sounds/${encodeURIComponent(created.id)}`;
    for (let attempt = 0; attempt <= pollingDelays.length; attempt += 1) {
      const status = await fetchJson(statusUrl, { signal, source: "Sound of Text" });
      if (status?.status === "Error") {
        throw createHttpError("Sound of Text could not generate the audio", 502);
      }
      if (status?.status === "Done") {
        let audioUrl;
        try {
          audioUrl = new URL(status.location);
        } catch {
          throw createHttpError("Sound of Text returned an invalid audio URL", 502);
        }
        if (audioUrl.protocol !== "https:" || audioUrl.hostname !== AUDIO_HOST) {
          throw createHttpError("Sound of Text returned an unsupported audio URL", 502);
        }
        return { audio_url: audioUrl.toString(), format: "mp3", voice, source: "Sound of Text" };
      }
      if (status?.status !== "Pending") {
        throw createHttpError("Sound of Text returned an invalid generation status", 502);
      }
      if (attempt < pollingDelays.length) {
        await wait(pollingDelays[attempt], signal);
      }
    }

    throw createHttpError("Sound of Text audio generation timed out", 504);
  }
};
