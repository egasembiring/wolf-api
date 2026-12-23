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

const wrapText = (text, maxCharacters = 14) => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";

  for (const word of words) {
    if (word.length > maxCharacters) {
      if (line) {
        lines.push(line);
        line = "";
      }
      for (let index = 0; index < word.length; index += maxCharacters) {
        lines.push(word.slice(index, index + maxCharacters));
      }
      continue;
    }

    const nextLine = line ? `${line} ${word}` : word;
    if (nextLine.length > maxCharacters) {
      lines.push(line);
      line = word;
    } else {
      line = nextLine;
    }
  }

  if (line) lines.push(line);
  return lines;
};

export default {
  name: "brat",
  category: "maker",
  description: "Generate a Brat-style SVG image from text",
  method: ["GET"],
  params: {
    text: {
      type: "string",
      required: true,
      description: "Text to render (up to 60 characters)"
    }
  },
  execute: async (_req, res, { input }) => {
    const text = input.text.trim().replace(/\s+/g, " ");
    if (text.length > 60) {
      const error = new Error("Parameter 'text' must be 60 characters or fewer");
      error.statusCode = 400;
      throw error;
    }

    const lines = wrapText(text);
    const fontSize = lines.length <= 2 ? 94 : lines.length <= 3 ? 82 : 70;
    const lineHeight = fontSize * 1.08;
    const firstLineY = 540 - ((lines.length - 1) * lineHeight) / 2;
    const renderedLines = lines
      .map(
        (line, index) =>
          `<tspan x="540" y="${firstLineY + index * lineHeight}">${escapeXml(line)}</tspan>`
      )
      .join("");

    res.type("image/svg+xml").send(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="#8ace00"/><text text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700" fill="#000">${renderedLines}</text></svg>`
    );
  }
};
