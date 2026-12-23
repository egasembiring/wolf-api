const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "color",
  category: "tools",
  description: "Convert a 3-digit or 6-digit hex color to RGB",
  method: ["GET"],
  params: {
    hex: { type: "string", required: true, description: "Hex color, with or without #" }
  },
  execute: async (_req, _res, { input }) => {
    const match = input.hex.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!match) {
      throw createHttpError("Parameter 'hex' must be a 3-digit or 6-digit hex color");
    }

    const value = match[1].length === 3
      ? [...match[1]].map((digit) => digit + digit).join("")
      : match[1];
    const red = Number.parseInt(value.slice(0, 2), 16);
    const green = Number.parseInt(value.slice(2, 4), 16);
    const blue = Number.parseInt(value.slice(4, 6), 16);

    return {
      hex: `#${value.toUpperCase()}`,
      rgb: { red, green, blue },
      css: `rgb(${red}, ${green}, ${blue})`
    };
  }
};
