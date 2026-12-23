const escapeXml = (value) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&apos;"
    };
    return entities[character];
  });

const normalizeColor = (value) => {
  const match = value.match(/^#?([0-9a-f]{6})$/i);
  return match ? `#${match[1]}` : null;
};

const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "placeholder",
  category: "maker",
  description: "Generate a simple custom SVG placeholder image",
  method: ["GET"],
  params: {
    text: { type: "string", default: "Wolf API", description: "Image label" },
    width: { type: "number", min: 64, max: 1200, default: 600 },
    height: { type: "number", min: 64, max: 1200, default: 400 },
    background: { type: "string", default: "334155" },
    foreground: { type: "string", default: "ffffff" }
  },
  execute: async (_req, res, { input }) => {
    if (input.text.length > 100) {
      throw createHttpError("Parameter 'text' must be 100 characters or fewer");
    }

    const background = normalizeColor(input.background);
    const foreground = normalizeColor(input.foreground);
    if (!background || !foreground) {
      throw createHttpError("Colors must be six-digit hexadecimal values");
    }

    const fontSize = Math.max(16, Math.min(64, Math.floor(input.width / 12)));
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${input.width}" height="${input.height}" viewBox="0 0 ${input.width} ${input.height}">` +
      `<rect width="100%" height="100%" fill="${background}"/>` +
      `<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="${fontSize}" fill="${foreground}">${escapeXml(input.text)}</text></svg>`;

    return res.type("image/svg+xml").send(svg);
  }
};
