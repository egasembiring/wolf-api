export default {
  name: "url-encode",
  category: "tools",
  description: "Percent-encode a string for use in a URL component",
  method: ["GET", "POST"],
  params: {
    text: { type: "string", required: true, description: "Text to encode" }
  },
  execute: async (_req, _res, { input }) => ({
    encoded: encodeURIComponent(input.text)
  })
};
