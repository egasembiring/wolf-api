export default {
  name: "slugify",
  category: "tools",
  description: "Convert text into a lowercase URL slug",
  method: ["GET", "POST"],
  params: {
    text: { type: "string", required: true, description: "Text to slugify" }
  },
  execute: async (_req, _res, { input }) => ({
    slug: input.text
      .normalize("NFKD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 200)
  })
};
