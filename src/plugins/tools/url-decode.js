const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "url-decode",
  category: "tools",
  description: "Decode a percent-encoded URL component",
  method: ["GET", "POST"],
  params: {
    text: { type: "string", required: true, description: "Text to decode" }
  },
  execute: async (_req, _res, { input }) => {
    try {
      return { decoded: decodeURIComponent(input.text) };
    } catch {
      throw createHttpError("Parameter 'text' contains invalid URL encoding");
    }
  }
};
