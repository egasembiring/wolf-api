export default {
  name: "word-count",
  category: "tools",
  description: "Count words, characters, lines, and UTF-8 bytes",
  method: ["GET", "POST"],
  params: {
    text: { type: "string", required: true, description: "Text to measure" }
  },
  execute: async (_req, _res, { input }) => {
    const words = input.text.match(/[\p{L}\p{N}]+/gu) || [];
    return {
      words: words.length,
      characters: Array.from(input.text).length,
      lines: input.text.split(/\r\n|\r|\n/).length,
      bytes: Buffer.byteLength(input.text, "utf8")
    };
  }
};
