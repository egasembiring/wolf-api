const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };
    return entities[character];
  });

export default {
  name: "html-escape",
  category: "tools",
  description: "Escape HTML special characters in plain text",
  method: ["GET", "POST"],
  params: {
    text: { type: "string", required: true, description: "Text to escape" }
  },
  execute: async (_req, _res, { input }) => ({
    escaped: escapeHtml(input.text)
  })
};
