import { createHttpError } from "../shared/provider.js";

const escapeXml = (value) =>
  value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  })[character]);

const color = (value, fallback) => {
  const match = /^#?([0-9a-f]{6})$/i.exec(value ?? "");
  return match ? `#${match[1]}` : fallback;
};

const checkedText = (value, key, max = 180) => {
  const normalized = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!normalized) throw createHttpError(`Parameter '${key}' cannot be empty`);
  if ([...normalized].length > max) throw createHttpError(`Parameter '${key}' must be ${max} characters or fewer`);
  return normalized;
};

const wrap = (value, maxLength = 28, maxLines = 5) => {
  const words = value.split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    if (word.length > maxLength) {
      if (line) lines.push(line);
      line = "";
      for (let index = 0; index < word.length; index += maxLength) {
        lines.push(word.slice(index, index + maxLength));
      }
      continue;
    }
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxLength) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) throw createHttpError(`Text must fit within ${maxLines} lines`);
  return lines;
};

const textElement = (value, x, y, {
  size = 48,
  fill = "#ffffff",
  weight = 600,
  anchor = "middle",
  family = "Arial, Helvetica, sans-serif",
  lineHeight = 1.2
} = {}) => {
  const lines = wrap(value);
  const offset = (lines.length - 1) * size * lineHeight / 2;
  return `<text x="${x}" y="${y - offset}" text-anchor="${anchor}" dominant-baseline="middle" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}">${lines.map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : size * lineHeight}">${escapeXml(line)}</tspan>`).join("")}</text>`;
};

const svg = ({ width = 1080, height = 1080, background = "#111827", accent = "#38bdf8", content }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${background}"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs>${content}</svg>`;

const sendSvg = (res, source) => res.type("image/svg+xml").send(source);
const make = (name, description, params, render) => ({
  name,
  category: "maker",
  description,
  method: ["GET", "POST"],
  params,
  execute: async (_req, res, { input }) => sendSvg(res, render(input))
});
const required = (key, max = 180) => ({ [key]: { type: "string", required: true, description: `Text up to ${max} characters` } });
const accentParam = { accent: { type: "string", description: "Six-digit hex accent color" } };
const requiredColor = (input) => color(input.accent, "#38bdf8");
const backgroundColor = (input) => color(input.background, "#111827");

export default [
  make("text-card", "Generate a square shareable card from short text.", {
    ...required("text"),
    ...accentParam,
    background: { type: "string" }
  }, (input) => svg({
    background: backgroundColor(input),
    accent: requiredColor(input),
    content: `<rect width="1080" height="1080" fill="url(#background)"/><rect x="70" y="70" width="940" height="940" rx="56" fill="#0b1220" fill-opacity=".72"/>${textElement(checkedText(input.text, "text"), 540, 540, { size: 66 })}`
  })),
  make("quote-card", "Create a quote image with an optional author credit.", {
    ...required("quote"),
    author: { type: "string" },
    ...accentParam
  }, (input) => {
    const quote = checkedText(input.quote, "quote", 240);
    const author = input.author ? checkedText(input.author, "author", 80) : "";
    return svg({
      background: "#0f172a",
      accent: requiredColor(input),
      content: `<rect width="1080" height="1080" fill="url(#background)"/><text x="110" y="220" font-family="Georgia,serif" font-size="180" fill="${requiredColor(input)}">“</text>${textElement(quote, 540, 500, { size: 54, family: "Georgia,serif" })}${author ? textElement(`— ${author}`, 540, 840, { size: 30, fill: "#cbd5e1", weight: 400 }) : ""}`
    });
  }),
  make("meme-card", "Create a two-caption meme layout without embedding third-party images.", {
    top: { type: "string", required: true },
    bottom: { type: "string", required: true }
  }, (input) => {
    const top = checkedText(input.top, "top", 100);
    const bottom = checkedText(input.bottom, "bottom", 100);
    return svg({
      content: `<rect width="1080" height="1080" fill="#334155"/><rect x="54" y="70" width="972" height="330" rx="28" fill="#f8fafc"/><rect x="54" y="680" width="972" height="330" rx="28" fill="#f8fafc"/><circle cx="540" cy="540" r="152" fill="#64748b"/><text x="540" y="550" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="120" fill="#fff">?</text>${textElement(top, 540, 235, { size: 44, fill: "#111827", weight: 700 })}${textElement(bottom, 540, 845, { size: 44, fill: "#111827", weight: 700 })}`
    });
  }),
  make("logo-card", "Create a simple text logo card with an accent mark.", {
    ...required("name", 60),
    tagline: { type: "string" },
    ...accentParam
  }, (input) => {
    const name = checkedText(input.name, "name", 60);
    const tagline = input.tagline ? checkedText(input.tagline, "tagline", 100) : "";
    return svg({
      width: 1200,
      height: 630,
      background: "#0b1220",
      accent: requiredColor(input),
      content: `<rect width="1200" height="630" fill="url(#background)"/><circle cx="180" cy="315" r="74" fill="${requiredColor(input)}"/><path d="M142 315l26 26 52-59" fill="none" stroke="#0b1220" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>${textElement(name, 700, 290, { size: 82, anchor: "middle" })}${tagline ? textElement(tagline, 700, 400, { size: 30, fill: "#cbd5e1", weight: 400 }) : ""}`
    });
  }),
  make("banner", "Create a wide banner with a title and subtitle.", {
    ...required("title"),
    subtitle: { type: "string" },
    ...accentParam
  }, (input) => {
    const title = checkedText(input.title, "title", 100);
    const subtitle = input.subtitle ? checkedText(input.subtitle, "subtitle", 160) : "";
    return svg({
      width: 1200,
      height: 400,
      background: "#1e1b4b",
      accent: requiredColor(input),
      content: `<rect width="1200" height="400" fill="url(#background)"/><circle cx="1040" cy="35" r="210" fill="#fff" fill-opacity=".08"/>${textElement(title, 600, subtitle ? 170 : 210, { size: 64 })}${subtitle ? textElement(subtitle, 600, 270, { size: 28, fill: "#e2e8f0", weight: 400 }) : ""}`
    });
  }),
  make("welcome-card", "Create a welcome card for a group member.", {
    group: { type: "string", required: true },
    member: { type: "string", required: true }
  }, (input) => {
    const group = checkedText(input.group, "group", 80);
    const member = checkedText(input.member, "member", 80);
    return svg({
      content: `<rect width="1080" height="1080" fill="url(#background)"/><circle cx="540" cy="320" r="145" fill="#fff" fill-opacity=".15"/><text x="540" y="340" text-anchor="middle" font-family="Arial,sans-serif" font-size="138" fill="#fff">✦</text>${textElement("Welcome!", 540, 590, { size: 76 })}${textElement(member, 540, 700, { size: 46, fill: "#bae6fd" })}${textElement(group, 540, 840, { size: 30, fill: "#e2e8f0", weight: 400 })}`
    });
  }),
  make("goodbye-card", "Create a friendly goodbye card for a group member.", {
    group: { type: "string", required: true },
    member: { type: "string", required: true }
  }, (input) => {
    const group = checkedText(input.group, "group", 80);
    const member = checkedText(input.member, "member", 80);
    return svg({
      background: "#1f2937",
      accent: "#64748b",
      content: `<rect width="1080" height="1080" fill="url(#background)"/><path d="M170 300h740M250 380h580" stroke="#fff" stroke-opacity=".14" stroke-width="22" stroke-linecap="round"/>${textElement("See you soon", 540, 550, { size: 70 })}${textElement(member, 540, 680, { size: 44, fill: "#e2e8f0" })}${textElement(group, 540, 830, { size: 28, fill: "#cbd5e1", weight: 400 })}`
    });
  }),
  make("sticker-text-svg", "Create a transparent SVG text design for a downstream sticker converter; this is not WebP.", {
    ...required("text", 80),
    ...accentParam
  }, (input) => {
    const lines = wrap(checkedText(input.text, "text", 80), 12, 4);
    const fontSize = lines.length > 2 ? 72 : 90;
    const firstY = 256 - (lines.length - 1) * fontSize * 0.58;
    const text = lines.map((line, index) => `<text x="256" y="${firstY + index * fontSize * 1.16}" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="${fontSize}" font-weight="800" fill="${requiredColor(input)}" stroke="#fff" stroke-width="16" stroke-linejoin="round" paint-order="stroke">${escapeXml(line)}</text>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${text}</svg>`;
  }),
  make("profile-card", "Create a profile card with initials and a short role.", {
    ...required("name", 80),
    role: { type: "string" },
    ...accentParam
  }, (input) => {
    const name = checkedText(input.name, "name", 80);
    const role = input.role ? checkedText(input.role, "role", 80) : "";
    const initials = name.split(/\s+/).slice(0, 2).map((part) => [...part][0]).join("").toUpperCase();
    return svg({
      content: `<rect width="1080" height="1080" fill="url(#background)"/><circle cx="540" cy="360" r="190" fill="${requiredColor(input)}"/><text x="540" y="385" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-weight="700" font-size="130" fill="#fff">${escapeXml(initials)}</text>${textElement(name, 540, 680, { size: 58 })}${role ? textElement(role, 540, 790, { size: 32, fill: "#cbd5e1", weight: 400 }) : ""}`
    });
  }),
  make("thumbnail-card", "Create a 16:9 video thumbnail with a title and subtitle.", {
    ...required("title"),
    subtitle: { type: "string" },
    ...accentParam
  }, (input) => {
    const title = checkedText(input.title, "title", 120);
    const subtitle = input.subtitle ? checkedText(input.subtitle, "subtitle", 100) : "";
    return svg({
      width: 1280,
      height: 720,
      background: "#7f1d1d",
      accent: requiredColor(input),
      content: `<rect width="1280" height="720" fill="url(#background)"/><path d="M0 520L1280 180v540H0z" fill="#020617" fill-opacity=".55"/>${textElement(title, 640, 390, { size: 72 })}${subtitle ? textElement(subtitle, 640, 510, { size: 34, fill: "#e2e8f0", weight: 400 }) : ""}`
    });
  }),
  make("poll-card", "Create a poll graphic with up to five answer choices.", {
    question: { type: "string", required: true },
    options: { type: "string", required: true },
    ...accentParam
  }, (input) => {
    const question = checkedText(input.question, "question", 120);
    const options = input.options.split(",").map((option) => checkedText(option, "options", 50)).filter(Boolean);
    if (options.length < 2 || options.length > 5) throw createHttpError("Provide 2 to 5 comma-separated poll options");
    const rows = options.map((option, index) => `<rect x="150" y="${400 + index * 112}" width="780" height="82" rx="22" fill="#fff" fill-opacity=".12"/><circle cx="195" cy="${441 + index * 112}" r="18" fill="${requiredColor(input)}"/>${textElement(option, 250, 441 + index * 112, { size: 28, anchor: "start" })}`).join("");
    return svg({
      content: `<rect width="1080" height="1080" fill="url(#background)"/>${textElement(question, 540, 235, { size: 48 })}${rows}`
    });
  }),
  make("event-card", "Create an event announcement graphic.", {
    ...required("title"),
    date: { type: "string", required: true },
    location: { type: "string", required: true },
    ...accentParam
  }, (input) => {
    const title = checkedText(input.title, "title", 100);
    const date = checkedText(input.date, "date", 60);
    const location = checkedText(input.location, "location", 100);
    return svg({
      background: "#164e63",
      accent: requiredColor(input),
      content: `<rect width="1080" height="1080" fill="url(#background)"/><rect x="96" y="120" width="888" height="840" rx="44" fill="#082f49" fill-opacity=".62"/><text x="540" y="300" text-anchor="middle" font-family="Arial,sans-serif" font-size="30" fill="${requiredColor(input)}">YOU ARE INVITED</text>${textElement(title, 540, 470, { size: 60 })}${textElement(date, 540, 650, { size: 36, fill: "#e0f2fe" })}${textElement(location, 540, 790, { size: 32, fill: "#cbd5e1", weight: 400 })}`
    });
  }),
  make("birthday-card", "Create a birthday greeting card.", required("name", 80), (input) => {
    const name = checkedText(input.name, "name", 80);
    return svg({
      background: "#701a75",
      accent: "#f0abfc",
      content: `<rect width="1080" height="1080" fill="url(#background)"/><text x="170" y="210" font-size="76" fill="#fef08a">✦</text><text x="880" y="270" font-size="66" fill="#bae6fd">✦</text><text x="250" y="850" font-size="72" fill="#fde68a">✦</text>${textElement("Happy Birthday", 540, 440, { size: 72 })}${textElement(name, 540, 580, { size: 58, fill: "#fef08a" })}${textElement("Wishing you a joyful year ahead", 540, 720, { size: 28, fill: "#fce7f3", weight: 400 })}`
    });
  }),
  make("announcement-card", "Create a readable announcement graphic.", {
    ...required("title", 100),
    message: { type: "string", required: true },
    ...accentParam
  }, (input) => {
    const title = checkedText(input.title, "title", 100);
    const message = checkedText(input.message, "message", 240);
    return svg({
      content: `<rect width="1080" height="1080" fill="url(#background)"/><rect x="96" y="140" width="888" height="800" rx="48" fill="#0b1220" fill-opacity=".65"/><rect x="96" y="140" width="888" height="28" rx="14" fill="${requiredColor(input)}"/>${textElement(title, 540, 350, { size: 58 })}${textElement(message, 540, 610, { size: 36, fill: "#e2e8f0", weight: 400 })}`
    });
  }),
  make("status-card", "Create a square social status graphic.", {
    ...required("text", 200),
    ...accentParam
  }, (input) => {
    const text = checkedText(input.text, "text", 200);
    return svg({
      background: "#064e3b",
      accent: requiredColor(input),
      content: `<rect width="1080" height="1080" fill="url(#background)"/><circle cx="540" cy="540" r="410" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="3"/>${textElement(text, 540, 540, { size: 54 })}`
    });
  }),
  make("music-card", "Create a share card for a song and artist.", {
    ...required("title", 100),
    artist: { type: "string", required: true },
    ...accentParam
  }, (input) => {
    const title = checkedText(input.title, "title", 100);
    const artist = checkedText(input.artist, "artist", 80);
    return svg({
      background: "#312e81",
      accent: requiredColor(input),
      content: `<rect width="1080" height="1080" fill="url(#background)"/><circle cx="540" cy="390" r="210" fill="#fff" fill-opacity=".14"/><circle cx="540" cy="390" r="130" fill="${requiredColor(input)}" fill-opacity=".75"/><path d="M515 320v150a54 54 0 1 1-28-47V290l170-35v185a54 54 0 1 1-28-47V220z" fill="#fff"/>${textElement(title, 540, 730, { size: 52 })}${textElement(artist, 540, 830, { size: 32, fill: "#e2e8f0", weight: 400 })}`
    });
  }),
  make("code-card", "Create a code snippet graphic with a syntax-neutral monospace style.", {
    code: { type: "string", required: true },
    language: { type: "string" }
  }, (input) => {
    const code = String(input.code ?? "").replace(/\r\n/g, "\n").trim();
    if (!code) throw createHttpError("Parameter 'code' cannot be empty");
    if ([...code].length > 360) throw createHttpError("Code must be 360 characters or fewer");
    const language = input.language ? checkedText(input.language, "language", 24) : "code";
    const lines = code.split(/\r?\n/);
    if (lines.length > 10 || lines.some((line) => [...line].length > 44)) {
      throw createHttpError("Code must fit within 10 lines of 44 characters each");
    }
    const rendered = lines.map((line, index) => `<text x="120" y="${270 + index * 52}" font-family="monospace" font-size="28" fill="#e2e8f0">${escapeXml(line)}</text>`).join("");
    return svg({
      width: 1200,
      height: 760,
      background: "#0f172a",
      accent: "#334155",
      content: `<rect width="1200" height="760" fill="#0f172a"/><rect x="60" y="70" width="1080" height="620" rx="28" fill="#020617"/><circle cx="105" cy="115" r="10" fill="#fb7185"/><circle cx="140" cy="115" r="10" fill="#facc15"/><circle cx="175" cy="115" r="10" fill="#4ade80"/><text x="230" y="122" font-family="Arial,sans-serif" font-size="22" fill="#94a3b8">${escapeXml(language)}</text>${rendered}`
    });
  }),
  make("link-card", "Create a share card for an HTTPS link.", {
    url: { type: "string", required: true },
    title: { type: "string", required: true }
  }, (input) => {
    let url;
    try { url = new URL(input.url); } catch { throw createHttpError("Provide a valid absolute URL"); }
    if (url.protocol !== "https:" || url.username || url.password) throw createHttpError("Link cards support safe HTTPS URLs only");
    const title = checkedText(input.title, "title", 100);
    return svg({
      width: 1200,
      height: 630,
      content: `<rect width="1200" height="630" fill="url(#background)"/><rect x="80" y="80" width="1040" height="470" rx="40" fill="#0b1220" fill-opacity=".76"/><circle cx="175" cy="175" r="30" fill="${requiredColor({})}"/>${textElement(title, 600, 290, { size: 56 })}${textElement(url.hostname, 600, 390, { size: 26, fill: "#cbd5e1", weight: 400 })}`
    });
  }),
  make("scoreboard-card", "Create a simple two-team scoreboard.", {
    left: { type: "string", required: true },
    left_score: { type: "number", required: true, min: 0, max: 999 },
    right: { type: "string", required: true },
    right_score: { type: "number", required: true, min: 0, max: 999 },
    ...accentParam
  }, (input) => {
    const left = checkedText(input.left, "left", 60);
    const right = checkedText(input.right, "right", 60);
    return svg({
      width: 1200,
      height: 630,
      content: `<rect width="1200" height="630" fill="url(#background)"/><rect x="80" y="90" width="1040" height="450" rx="40" fill="#0b1220" fill-opacity=".7"/>${textElement(left, 320, 250, { size: 42 })}${textElement(right, 880, 250, { size: 42 })}${textElement(String(input.left_score), 320, 400, { size: 110, fill: requiredColor(input) })}<text x="600" y="408" text-anchor="middle" font-family="Arial,sans-serif" font-size="52" fill="#cbd5e1">:</text>${textElement(String(input.right_score), 880, 400, { size: 110, fill: requiredColor(input) })}`
    });
  }),
  make("group-rules-card", "Create a group rules graphic from a short list.", {
    group: { type: "string", required: true },
    rules: { type: "string", required: true },
    ...accentParam
  }, (input) => {
    const group = checkedText(input.group, "group", 80);
    const rules = input.rules.split("|").map((rule) => checkedText(rule, "rules", 50)).filter(Boolean);
    if (rules.length < 1 || rules.length > 8) throw createHttpError("Provide 1 to 8 rules separated by |");
    const rows = rules.map((rule, index) => `<circle cx="155" cy="${350 + index * 76}" r="18" fill="${requiredColor(input)}"/><text x="200" y="${359 + index * 76}" font-family="Arial,sans-serif" font-size="28" fill="#f8fafc">${escapeXml(rule)}</text>`).join("");
    return svg({
      width: 1080,
      height: 1080,
      content: `<rect width="1080" height="1080" fill="url(#background)"/><rect x="70" y="80" width="940" height="920" rx="42" fill="#0b1220" fill-opacity=".72"/>${textElement(group, 540, 200, { size: 52 })}<text x="540" y="285" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" fill="${requiredColor(input)}">GROUP GUIDELINES</text>${rows}`
    });
  }),
  make("text-effect", "Generate a local SVG text effect with one of six styles.", {
    text: { type: "string", required: true },
    style: {
      type: "string",
      default: "neon",
      enum: ["neon", "glitch", "chrome", "retro", "fire", "ice"]
    },
    ...accentParam
  }, (input) => {
    const text = checkedText(input.text, "text", 100);
    const styles = {
      neon: { background: "#0b1020", accent: "#22d3ee", fill: "#f8fafc", stroke: "#0891b2", filter: "glow" },
      glitch: { background: "#111827", accent: "#f43f5e", fill: "#f8fafc", stroke: "#22d3ee", filter: "none" },
      chrome: { background: "#0f172a", accent: "#cbd5e1", fill: "#f8fafc", stroke: "#64748b", filter: "glow" },
      retro: { background: "#431407", accent: "#fb923c", fill: "#ffedd5", stroke: "#9a3412", filter: "shadow" },
      fire: { background: "#1c1917", accent: "#f97316", fill: "#fef3c7", stroke: "#dc2626", filter: "glow" },
      ice: { background: "#082f49", accent: "#38bdf8", fill: "#f0f9ff", stroke: "#7dd3fc", filter: "glow" }
    };
    const selected = styles[input.style ?? "neon"];
    const accent = color(input.accent, selected.accent);
    const lines = wrap(text, 20, 3);
    const size = lines.length > 1 ? 72 : 92;
    const startY = 540 - (lines.length - 1) * size * 0.62;
    const layers = lines.map((line, index) => {
      const y = startY + index * size * 1.24;
      const rendered = escapeXml(line);
      if (input.style === "glitch") {
        return `<text x="540" y="${y + 4}" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="${size}" font-weight="800" fill="${accent}" opacity=".85">${rendered}</text><text x="540" y="${y - 4}" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="${size}" font-weight="800" fill="#22d3ee" opacity=".8">${rendered}</text><text x="540" y="${y}" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="${size}" font-weight="800" fill="${selected.fill}" stroke="#111827" stroke-width="2" paint-order="stroke">${rendered}</text>`;
      }
      return `<text x="540" y="${y}" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="${size}" font-weight="800" fill="${selected.fill}" stroke="${accent}" stroke-width="3" paint-order="stroke" filter="url(#${selected.filter})">${rendered}</text>`;
    }).join("");
    const effects = `<filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="8" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="shadow" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="8" dy="10" stdDeviation="3" flood-color="#1c1917"/></filter>`;
    const background = `<rect width="1080" height="1080" fill="url(#background)"/><rect x="56" y="56" width="968" height="968" rx="48" fill="#020617" fill-opacity=".3"/>`;
    return svg({
      background: selected.background,
      accent,
      content: `<defs>${effects}</defs>${background}${layers}`
    });
  })
];
