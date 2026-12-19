import { randomBytes, randomInt } from "node:crypto";
import { isIP } from "node:net";
import { createHttpError } from "../shared/provider.js";
import { downloadWithCobalt } from "../shared/cobalt.js";

const endpoint = (name, description, params, execute) => ({
  name,
  category: "tools",
  description,
  method: ["GET", "POST"],
  params,
  execute
});
const textParam = { text: { type: "string", required: true } };
const mathematicalStyles = {
  bold: { upper: 0x1d400, lower: 0x1d41a, digits: 0x1d7ce },
  italic: { upper: 0x1d434, lower: 0x1d44e },
  "bold-italic": { upper: 0x1d468, lower: 0x1d482 },
  sans: { upper: 0x1d5a0, lower: 0x1d5ba, digits: 0x1d7e2 },
  "sans-bold": { upper: 0x1d5d4, lower: 0x1d5ee, digits: 0x1d7ec },
  monospace: { upper: 0x1d670, lower: 0x1d68a, digits: 0x1d7f6 }
};
const text = (value, max = 10_000) => {
  if (value.length > max) throw createHttpError(`Text must be ${max} characters or fewer`);
  return value;
};
const styleText = (value, style) => [...value].map((character) => {
  const codePoint = character.codePointAt(0);
  const ranges = mathematicalStyles[style];
  if (codePoint >= 65 && codePoint <= 90) {
    return String.fromCodePoint(ranges.upper + codePoint - 65);
  }
  if (codePoint >= 97 && codePoint <= 122) {
    if (style === "italic" && character === "h") return "\u210e";
    return String.fromCodePoint(ranges.lower + codePoint - 97);
  }
  if (ranges.digits && codePoint >= 48 && codePoint <= 57) {
    return String.fromCodePoint(ranges.digits + codePoint - 48);
  }
  return character;
}).join("");
const unitParam = (units) => ({
  value: { type: "number", required: true },
  from: { type: "string", required: true, enum: Object.keys(units) },
  to: { type: "string", required: true, enum: Object.keys(units) }
});
const convertUnits = (value, from, to, units) => {
  const converted = value * units[from] / units[to];
  if (!Number.isFinite(converted)) throw createHttpError("Conversion result is outside the supported range");
  return Number(converted.toPrecision(10));
};
const normalizeWhatsAppPhone = (value, countryCode) => {
  const phone = value.trim();
  const country = countryCode.replace(/^\+/, "");
  if (!/^\+?[0-9\s().-]+$/.test(phone) || !/^[1-9]\d{0,2}$/.test(country)) {
    throw createHttpError("Provide a phone number and a valid 1-3 digit country calling code");
  }

  let digits = phone.replace(/\D/g, "");
  if (phone.startsWith("00")) digits = digits.slice(2);
  else if (!phone.startsWith("+")) {
    if (digits.startsWith("0")) digits = `${country}${digits.slice(1)}`;
    else if (!digits.startsWith(country)) digits = `${country}${digits}`;
  }
  if (!/^[1-9]\d{6,14}$/.test(digits)) {
    throw createHttpError("Phone number must normalize to 7-15 digits in international format");
  }
  return digits;
};
const escapeVCardText = (value) =>
  value.trim().replace(/[\r\n]+/g, " ").replace(/[\\,;]/g, "\\$&");

const morseEncodeMap = {
  a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.",
  g: "--.", h: "....", i: "..", j: ".---", k: "-.-", l: ".-..",
  m: "--", n: "-.", o: "---", p: ".--.", q: "--.-", r: ".-.",
  s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-",
  y: "-.--", z: "--..", "0": "-----", "1": ".----", "2": "..---",
  "3": "...--", "4": "....-", "5": ".....", "6": "-....",
  "7": "--...", "8": "---..", "9": "----.", ".": ".-.-.-",
  ",": "--..--", "?": "..--..", "!": "-.-.--", " ": "/"
};
const morseDecodeMap = Object.fromEntries(
  Object.entries(morseEncodeMap).map(([character, code]) => [code, character])
);
const htmlEntities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'" };
const textUnits = ["seconds", "minutes", "hours", "days"];
const timeFactors = { seconds: 1, minutes: 60, hours: 3600, days: 86400 };
const audioSourceDomains = [
  "youtube.com", "youtu.be", "tiktok.com", "vt.tiktok.com", "vm.tiktok.com",
  "soundcloud.com", "facebook.com", "fb.watch", "x.com", "twitter.com",
  "reddit.com", "redd.it", "vimeo.com", "twitch.tv", "pinterest.com", "pin.it"
];

export default [
  endpoint("whatsapp-format", "Format a message with WhatsApp text styles or list/quote layout.", {
    text: { type: "string", required: true },
    style: {
      type: "string",
      required: true,
      enum: ["bold", "italic", "strikethrough", "monospace", "quote", "bullets", "numbered"]
    }
  }, async (_req, _res, { input }) => {
    const source = text(input.text, 5000);
    const lines = source.split(/\r?\n/);
    const formatted = {
      bold: `*${source}*`,
      italic: `_${source}_`,
      strikethrough: `~${source}~`,
      monospace: source.includes("\n") ? `\`\`\`\n${source}\n\`\`\`` : `\`${source}\``,
      quote: lines.map((line) => `> ${line}`).join("\n"),
      bullets: lines.map((line) => `• ${line}`).join("\n"),
      numbered: lines.map((line, index) => `${index + 1}. ${line}`).join("\n")
    }[input.style];
    return { style: input.style, formatted };
  }),
  endpoint("text-style", "Convert Latin letters and supported digits into Unicode styles for WhatsApp messages.", {
    text: { type: "string", required: true },
    style: { type: "string", required: true, enum: Object.keys(mathematicalStyles) }
  }, async (_req, _res, { input }) => {
    const source = text(input.text, 2000);
    if (!source.trim()) throw createHttpError("Text cannot be empty");
    return { style: input.style, formatted: styleText(source, input.style) };
  }),
  endpoint("whatsapp-contact", "Normalize a phone number and build a WhatsApp click-to-chat URL plus a conventional phone JID.", {
    phone: { type: "string", required: true },
    country_code: { type: "string", default: "62" },
    text: { type: "string" }
  }, async (_req, _res, { input }) => {
    const digits = normalizeWhatsAppPhone(input.phone, input.country_code ?? "62");
    const message = input.text ? text(input.text, 1000) : "";
    const url = new URL(`https://wa.me/${digits}`);
    if (message) url.searchParams.set("text", message);
    return {
      phone_e164: `+${digits}`,
      legacy_jid: `${digits}@s.whatsapp.net`,
      whatsapp_url: url.toString(),
      note: "Verify the number with your WhatsApp client before sending; phone-number JIDs are not guaranteed for every account."
    };
  }),
  endpoint("whatsapp-vcard", "Build a sanitized vCard contact payload for WhatsApp bot libraries.", {
    name: { type: "string", required: true },
    phone: { type: "string", required: true },
    country_code: { type: "string", default: "62" }
  }, async (_req, _res, { input }) => {
    const name = text(input.name, 128);
    if (!name.trim()) throw createHttpError("Contact name cannot be empty");
    const safeName = escapeVCardText(name);
    const digits = normalizeWhatsAppPhone(input.phone, input.country_code ?? "62");
    const vcard = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `FN:${safeName}`,
      `TEL;TYPE=CELL:+${digits}`,
      "END:VCARD"
    ].join("\r\n");
    return { display_name: name.trim(), phone_e164: `+${digits}`, vcard };
  }),
  endpoint("audio-convert", "Extract audio from a supported media URL as MP3, OGG, WAV, or Opus using your configured Cobalt instance.", {
    url: { type: "string", required: true },
    format: { type: "string", enum: ["mp3", "ogg", "wav", "opus"] }
  }, async (_req, _res, { input, signal }) =>
    downloadWithCobalt({
      url: input.url,
      domains: audioSourceDomains,
      mode: "audio",
      audioFormat: input.format ?? "mp3",
      signal
    })),
  endpoint("rot13", "Encode or decode text with the ROT13 letter substitution.", textParam, async (_req, _res, { input }) => ({
    result: text(input.text).replace(/[a-z]/gi, (character) => {
      const base = character <= "Z" ? 65 : 97;
      return String.fromCharCode(((character.charCodeAt(0) - base + 13) % 26) + base);
    })
  })),
  endpoint("hex-encode", "Encode UTF-8 text as hexadecimal.", textParam, async (_req, _res, { input }) => ({
    hex: Buffer.from(text(input.text)).toString("hex")
  })),
  endpoint("hex-decode", "Decode a hexadecimal string as UTF-8 text.", {
    hex: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    if (!/^(?:[0-9a-f]{2})*$/i.test(input.hex) || input.hex.length > 20_000) {
      throw createHttpError("'hex' must contain an even number of hexadecimal characters");
    }
    return { text: Buffer.from(input.hex, "hex").toString("utf8") };
  }),
  endpoint("binary-encode", "Encode UTF-8 text as a space-separated binary string.", textParam, async (_req, _res, { input }) => ({
    binary: [...Buffer.from(text(input.text))].map((byte) => byte.toString(2).padStart(8, "0")).join(" ")
  })),
  endpoint("binary-decode", "Decode space-separated 8-bit binary bytes as UTF-8.", {
    binary: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const bytes = input.binary.trim().split(/\s+/);
    if (bytes.length > 10_000 || bytes.some((byte) => !/^[01]{8}$/.test(byte))) {
      throw createHttpError("'binary' must contain up to 10000 space-separated 8-bit values");
    }
    return { text: Buffer.from(bytes.map((byte) => Number.parseInt(byte, 2))).toString("utf8") };
  }),
  endpoint("morse-encode", "Encode letters, digits, and common punctuation as Morse code.", textParam, async (_req, _res, { input }) => {
    const source = text(input.text, 2_000).toLowerCase();
    const unsupported = [...source].find((character) => !(character in morseEncodeMap));
    if (unsupported) throw createHttpError(`Unsupported Morse character: '${unsupported}'`);
    return { morse: [...source].map((character) => morseEncodeMap[character]).join(" ") };
  }),
  endpoint("morse-decode", "Decode standard Morse letters and digits.", {
    morse: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const codes = input.morse.trim().split(/\s+/);
    if (codes.length > 2_000 || codes.some((code) => !/^[.-]+$/.test(code) && code !== "/")) {
      throw createHttpError("'morse' must contain valid dot/dash codes separated by spaces");
    }
    const decoded = codes.map((code) => {
      if (code === "/") return " ";
      const character = morseDecodeMap[code];
      if (!character) throw createHttpError(`Unknown Morse code: '${code}'`);
      return character;
    }).join("");
    return { text: decoded };
  }),
  endpoint("reverse", "Reverse text by Unicode code point.", textParam, async (_req, _res, { input }) => ({
    result: [...text(input.text)].reverse().join("")
  })),
  endpoint("unique-lines", "Remove duplicate lines while preserving their first occurrence.", textParam, async (_req, _res, { input }) => {
    const lines = text(input.text).split(/\r?\n/);
    const unique = [...new Set(lines)];
    return { lines: unique, removed: lines.length - unique.length };
  }),
  endpoint("sort-lines", "Sort text lines alphabetically, case-insensitively.", textParam, async (_req, _res, { input }) => ({
    lines: text(input.text).split(/\r?\n/).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
  })),
  endpoint("extract-links", "Extract HTTP and HTTPS links from text.", textParam, async (_req, _res, { input }) => ({
    links: [...new Set(text(input.text).match(/https?:\/\/[^\s<>"']+/gi) || [])]
  })),
  endpoint("extract-emails", "Extract email-like addresses from text.", textParam, async (_req, _res, { input }) => ({
    emails: [...new Set(text(input.text).match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi) || [])]
  })),
  endpoint("extract-hashtags", "Extract unique hashtags from text.", textParam, async (_req, _res, { input }) => ({
    hashtags: [...new Set(text(input.text).match(/#[\p{L}\p{N}_]+/gu) || [])]
  })),
  endpoint("extract-mentions", "Extract unique @mentions from text.", textParam, async (_req, _res, { input }) => ({
    mentions: [...new Set(text(input.text).match(/@[\p{L}\p{N}_.-]+/gu) || [])]
  })),
  endpoint("emoji-count", "Count emoji grapheme clusters in a message.", textParam, async (_req, _res, { input }) => {
    const source = text(input.text);
    const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(source);
    const emojis = [...segments].map(({ segment }) => segment).filter((segment) => /\p{Extended_Pictographic}/u.test(segment));
    return { count: emojis.length, emojis };
  }),
  endpoint("temperature", "Convert between Celsius, Fahrenheit, and Kelvin.", {
    value: { type: "number", required: true },
    from: { type: "string", required: true, enum: ["c", "f", "k"] },
    to: { type: "string", required: true, enum: ["c", "f", "k"] }
  }, async (_req, _res, { input }) => {
    const celsius = input.from === "c" ? input.value : input.from === "f" ? (input.value - 32) * 5 / 9 : input.value - 273.15;
    if (celsius < -273.15) throw createHttpError("Temperature cannot be below absolute zero");
    const value = input.to === "c" ? celsius : input.to === "f" ? celsius * 9 / 5 + 32 : celsius + 273.15;
    return { value: Number(value.toPrecision(8)), unit: input.to };
  }),
  endpoint("length-convert", "Convert common metric and imperial length units.", unitParam({ mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, mi: 1609.344 }), async (_req, _res, { input }) => ({
    value: convertUnits(input.value, input.from, input.to, { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, mi: 1609.344 }),
    unit: input.to
  })),
  endpoint("weight-convert", "Convert common metric and imperial mass units.", unitParam({ mg: 0.001, g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 }), async (_req, _res, { input }) => ({
    value: convertUnits(input.value, input.from, input.to, { mg: 0.001, g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 }),
    unit: input.to
  })),
  endpoint("volume-convert", "Convert common cooking and metric volume units.", unitParam({ ml: 1, l: 1000, tsp: 4.92892159375, tbsp: 14.78676478125, cup: 236.5882365 }), async (_req, _res, { input }) => ({
    value: convertUnits(input.value, input.from, input.to, { ml: 1, l: 1000, tsp: 4.92892159375, tbsp: 14.78676478125, cup: 236.5882365 }),
    unit: input.to
  })),
  endpoint("time-convert", "Convert between seconds, minutes, hours, and days.", {
    value: { type: "number", required: true },
    from: { type: "string", required: true, enum: textUnits },
    to: { type: "string", required: true, enum: textUnits }
  }, async (_req, _res, { input }) => ({
    value: convertUnits(input.value, input.from, input.to, timeFactors),
    unit: input.to
  })),
  endpoint("ip-check", "Validate whether a string is an IPv4 or IPv6 address.", {
    ip: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const version = isIP(input.ip);
    return { ip: input.ip, valid: version !== 0, version: version || null };
  }),
  endpoint("markdown-escape", "Escape Markdown metacharacters in plain text.", textParam, async (_req, _res, { input }) => ({
    escaped: text(input.text).replace(/([\\`*_{}[\]()#+.!|>~-])/g, "\\$1")
  })),
  endpoint("html-unescape", "Decode a small safe set of common HTML entities.", textParam, async (_req, _res, { input }) => ({
    text: text(input.text).replace(/&(amp|lt|gt|quot|#39|apos);/g, (entity) => htmlEntities[entity] ?? entity)
  })),
  endpoint("url-parse", "Parse an HTTP or HTTPS URL into its components.", {
    url: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    let url;
    try {
      url = new URL(input.url);
    } catch {
      throw createHttpError("Provide a valid absolute URL");
    }
    if (!["http:", "https:"].includes(url.protocol)) throw createHttpError("Only HTTP and HTTPS URLs are supported");
    return { protocol: url.protocol.slice(0, -1), hostname: url.hostname, port: url.port || null, pathname: url.pathname, query: Object.fromEntries(url.searchParams), hash: url.hash.slice(1) || null };
  }),
  endpoint("random-string", "Generate a cryptographically random alphanumeric string.", {
    length: { type: "number", min: 1, max: 256 }
  }, async (_req, _res, { input }) => {
    const length = input.length ?? 32;
    const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let value = "";
    while (value.length < length) {
      for (const byte of randomBytes(length)) {
        if (byte < 248) value += alphabet[byte % alphabet.length];
        if (value.length === length) break;
      }
    }
    return { value, length };
  }),
  endpoint("shuffle-list", "Securely shuffle comma-separated items.", {
    items: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const items = input.items.split(",").map((item) => item.trim()).filter(Boolean);
    if (items.length < 1 || items.length > 500) throw createHttpError("Provide between 1 and 500 items");
    for (let index = items.length - 1; index > 0; index--) {
      const swapIndex = randomInt(index + 1);
      [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
    }
    return { items };
  }),
  endpoint("text-statistics", "Return character, word, line, and whitespace counts.", textParam, async (_req, _res, { input }) => {
    const source = text(input.text);
    return {
      characters: [...source].length,
      characters_without_spaces: [...source.replace(/\s/g, "")].length,
      words: source.trim() ? source.trim().split(/\s+/).length : 0,
      lines: source ? source.split(/\r?\n/).length : 0,
      bytes_utf8: Buffer.byteLength(source, "utf8")
    };
  }),
  endpoint("sanitize-filename", "Replace filesystem-sensitive filename characters with underscores.", {
    filename: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const filename = input.filename.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/[. ]+$/g, "").slice(0, 180);
    if (!filename || filename === "." || filename === "..") throw createHttpError("Provide a usable filename");
    return { filename };
  }),
  endpoint("emoji-codepoint", "Return Unicode code points for an emoji or text string.", {
    text: { type: "string", required: true }
  }, async (_req, _res, { input }) => ({
    codepoints: [...text(input.text, 500)].map((character) => `U+${character.codePointAt(0).toString(16).toUpperCase()}`)
  })),
  endpoint("codepoint-emoji", "Convert hexadecimal Unicode code points to text.", {
    codepoints: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const values = input.codepoints.trim().split(/[\s,]+/);
    if (values.length > 100 || values.some((value) => !/^(?:U\+)?[0-9a-f]{1,6}$/i.test(value))) {
      throw createHttpError("Provide up to 100 hexadecimal Unicode code points");
    }
    const points = values.map((value) => Number.parseInt(value.replace(/^U\+/i, ""), 16));
    if (points.some((point) => point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff))) {
      throw createHttpError("Code points must be valid Unicode scalar values");
    }
    return { text: String.fromCodePoint(...points) };
  }),
  endpoint("palindrome", "Check whether text is a palindrome, ignoring punctuation and case.", textParam, async (_req, _res, { input }) => {
    const normalized = text(input.text).toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    return { palindrome: normalized === [...normalized].reverse().join(""), normalized };
  }),
  endpoint("vowel-count", "Count English vowel letters in text.", textParam, async (_req, _res, { input }) => {
    const matches = text(input.text).match(/[aeiou]/gi) || [];
    return { count: matches.length, vowels: { a: 0, e: 0, i: 0, o: 0, u: 0, ...Object.fromEntries(["a", "e", "i", "o", "u"].map((vowel) => [vowel, (input.text.match(new RegExp(vowel, "gi")) || []).length])) } };
  }),
  endpoint("initials", "Create initials from a name or phrase.", textParam, async (_req, _res, { input }) => {
    const parts = text(input.text).trim().split(/\s+/).filter(Boolean);
    return { initials: parts.map((part) => [...part][0].toLocaleUpperCase()).join("") };
  }),
  endpoint("number-format", "Format a finite number for English or Indonesian locales.", {
    value: { type: "number", required: true },
    locale: { type: "string", enum: ["en-US", "id-ID"] }
  }, async (_req, _res, { input }) => ({
    value: new Intl.NumberFormat(input.locale ?? "en-US", { maximumFractionDigits: 8 }).format(input.value),
    locale: input.locale ?? "en-US"
  })),
  endpoint("date-difference", "Calculate the signed day difference between two ISO dates.", {
    from: { type: "string", required: true },
    to: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const parseDate = (value) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
      const date = new Date(`${value}T00:00:00.000Z`);
      return date.toISOString().slice(0, 10) === value ? date : null;
    };
    const from = parseDate(input.from);
    const to = parseDate(input.to);
    if (!from || !to) throw createHttpError("Dates must be valid YYYY-MM-DD values");
    return { days: Math.round((to - from) / 86_400_000), from: input.from, to: input.to };
  }),
  endpoint("word-frequency", "Count the most frequent words in a text.", {
    text: { type: "string", required: true },
    limit: { type: "number", min: 1, max: 100 }
  }, async (_req, _res, { input }) => {
    const words = text(input.text).toLocaleLowerCase().match(/[\p{L}\p{N}'-]+/gu) || [];
    const counts = new Map();
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    const frequency = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return { total_words: words.length, frequency: frequency.slice(0, input.limit ?? 20).map(([word, count]) => ({ word, count })) };
  }),
  endpoint("character-frequency", "Count the most frequent Unicode characters in a text.", {
    text: { type: "string", required: true },
    limit: { type: "number", min: 1, max: 100 }
  }, async (_req, _res, { input }) => {
    const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text(input.text));
    const counts = new Map();
    for (const { segment } of segments) counts.set(segment, (counts.get(segment) ?? 0) + 1);
    const frequency = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return { total_characters: [...counts.values()].reduce((sum, count) => sum + count, 0), frequency: frequency.slice(0, input.limit ?? 20).map(([character, count]) => ({ character, count })) };
  }),
  endpoint("line-number", "Add line numbers to a block of text.", {
    text: { type: "string", required: true },
    start: { type: "number", min: 1, max: 1_000_000 }
  }, async (_req, _res, { input }) => {
    const lines = text(input.text).split(/\r?\n/);
    const start = input.start ?? 1;
    return { text: lines.map((line, index) => `${start + index}. ${line}`).join("\n"), total_lines: lines.length };
  }),
  endpoint("bytes-format", "Convert a byte count into a human-readable IEC size.", {
    bytes: { type: "number", required: true, min: 0, max: Number.MAX_SAFE_INTEGER }
  }, async (_req, _res, { input }) => {
    if (!Number.isSafeInteger(input.bytes)) throw createHttpError("'bytes' must be a non-negative integer");
    const units = ["B", "KiB", "MiB", "GiB", "TiB"];
    let value = input.bytes;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex++;
    }
    return { bytes: input.bytes, value: Number(value.toFixed(2)), unit: units[unitIndex], formatted: `${Number(value.toFixed(2))} ${units[unitIndex]}` };
  }),
  endpoint("percentage", "Calculate what percentage one value is of another.", {
    part: { type: "number", required: true },
    total: { type: "number", required: true }
  }, async (_req, _res, { input }) => {
    if (input.total === 0) throw createHttpError("'total' cannot be zero");
    return { part: input.part, total: input.total, percentage: Number((input.part / input.total * 100).toPrecision(8)) };
  }),
  endpoint("base64url-encode", "Encode UTF-8 text using URL-safe Base64.", textParam, async (_req, _res, { input }) => ({
    encoded: Buffer.from(text(input.text)).toString("base64url")
  })),
  endpoint("base64url-decode", "Decode URL-safe Base64 into UTF-8 text.", {
    encoded: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    if (!/^[A-Za-z0-9_-]*$/.test(input.encoded) || input.encoded.length > 20_000 || input.encoded.length % 4 === 1) {
      throw createHttpError("'encoded' must be a valid unpadded Base64URL string");
    }
    const buffer = Buffer.from(input.encoded, "base64url");
    if (buffer.toString("base64url") !== input.encoded) throw createHttpError("'encoded' is not canonical Base64URL");
    return { text: buffer.toString("utf8") };
  }),
  endpoint("markdown-strip", "Convert common Markdown formatting into plain text.", textParam, async (_req, _res, { input }) => {
    const plain = text(input.text)
      .replace(/```[\w-]*\s*([\s\S]*?)```/g, "$1")
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s*[-*+]\s+/gm, "")
      .replace(/^\s*\d+\.\s+/gm, "")
      .replace(/(\*\*|__|\*|_|~~|`)/g, "");
    return { text: plain.trim() };
  })
];
