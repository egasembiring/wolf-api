const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "json-format",
  category: "tools",
  description: "Validate and pretty-print a JSON string",
  method: ["GET", "POST"],
  params: {
    text: { type: "string", required: true, description: "JSON to format" }
  },
  execute: async (_req, _res, { input }) => {
    if (Buffer.byteLength(input.text, "utf8") > 65_536) {
      throw createHttpError("JSON input must be 64 KiB or fewer");
    }
    try {
      return { formatted: JSON.stringify(JSON.parse(input.text), null, 2) };
    } catch {
      throw createHttpError("Parameter 'text' must contain valid JSON");
    }
  }
};
