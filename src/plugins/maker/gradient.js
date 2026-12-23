const normalizeColor = (value) => {
  const match = value.match(/^#?([0-9a-f]{6})$/i);
  return match ? `#${match[1]}` : null;
};

const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "gradient",
  category: "maker",
  description: "Generate a simple two-color SVG gradient",
  method: ["GET"],
  params: {
    from: { type: "string", default: "7c3aed", description: "Starting hex color" },
    to: { type: "string", default: "06b6d4", description: "Ending hex color" },
    direction: {
      type: "string",
      default: "diagonal",
      enum: ["horizontal", "vertical", "diagonal"]
    }
  },
  execute: async (_req, res, { input }) => {
    const from = normalizeColor(input.from);
    const to = normalizeColor(input.to);
    if (!from || !to) {
      throw createHttpError("Colors must be six-digit hexadecimal values");
    }

    const coordinates = {
      horizontal: ['x1="0%" y1="0%" x2="100%" y2="0%"', "horizontal"],
      vertical: ['x1="0%" y1="0%" x2="0%" y2="100%"', "vertical"],
      diagonal: ['x1="0%" y1="0%" x2="100%" y2="100%"', "diagonal"]
    }[input.direction];
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">` +
      `<defs><linearGradient id="g" ${coordinates[0]}><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>` +
      `<rect width="1200" height="630" fill="url(#g)"/></svg>`;

    return res.type("image/svg+xml").send(svg);
  }
};
