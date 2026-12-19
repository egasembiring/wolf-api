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
  name: "badge",
  category: "maker",
  description: "Generate a labeled SVG badge",
  method: ["GET"],
  params: {
    label: { type: "string", required: true },
    value: { type: "string", required: true },
    color: { type: "string", default: "475569" },
    value_color: { type: "string", default: "16a34a" }
  },
  execute: async (_req, res, { input }) => {
    if (input.label.length > 40 || input.value.length > 40) {
      throw createHttpError("Label and value must be 40 characters or fewer");
    }

    const labelColor = normalizeColor(input.color);
    const valueColor = normalizeColor(input.value_color);
    if (!labelColor || !valueColor) {
      throw createHttpError("Colors must be six-digit hexadecimal values");
    }

    const labelWidth = Math.max(110, input.label.length * 12 + 30);
    const valueWidth = Math.max(120, input.value.length * 12 + 30);
    const width = labelWidth + valueWidth;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="80" viewBox="0 0 ${width} 80">` +
      `<rect width="${labelWidth}" height="80" rx="8" fill="${labelColor}"/>` +
      `<path d="M${labelWidth - 8} 0h16v80h-16z" fill="${valueColor}"/>` +
      `<rect x="${labelWidth}" width="${valueWidth}" height="80" rx="8" fill="${valueColor}"/>` +
      `<text x="${labelWidth / 2}" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-size="24" fill="#fff">${escapeXml(input.label)}</text>` +
      `<text x="${labelWidth + valueWidth / 2}" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-size="24" fill="#fff">${escapeXml(input.value)}</text></svg>`;

    return res.type("image/svg+xml").send(svg);
  }
};
