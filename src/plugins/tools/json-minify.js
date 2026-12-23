const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "json-minify",
  category: "tools",
  description: "Validate and minify a JSON string",
  method: ["GET", "POST"],
  params: {
    text: { type: "string", required: true, description: "JSON to minify" }
  },
  execute: async (_req, _res, { input }) => {
    if (Buffer.byteLength(input.text, "utf8") > 65_536) {
      throw createHttpError("JSON input must be 64 KiB or fewer");
    }
    try {
      return { minified: JSON.stringify(JSON.parse(input.text)) };
    } catch {
      throw createHttpError("Parameter 'text' must contain valid JSON");
    }
  }
};
