const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "text-transform",
  category: "tools",
  description: "Transform text to upper, lower, title case, or reverse",
  method: ["GET", "POST"],
  params: {
    text: { type: "string", required: true, description: "Text to transform" },
    action: {
      type: "string",
      required: true,
      enum: ["upper", "lower", "title", "reverse"],
      description: "Transformation to apply"
    }
  },
  execute: async (_req, _res, { input }) => {
    if (Buffer.byteLength(input.text, "utf8") > 65_536) {
      throw createHttpError("Parameter 'text' must be 64 KiB or fewer");
    }

    let result;
    switch (input.action) {
      case "upper":
        result = input.text.toLocaleUpperCase();
        break;
      case "lower":
        result = input.text.toLocaleLowerCase();
        break;
      case "title":
        result = input.text.replace(/(^|[\s\p{P}])(\p{L})/gu, (_match, prefix, letter) =>
          prefix + letter.toLocaleUpperCase()
        );
        break;
      case "reverse":
        result = Array.from(input.text).reverse().join("");
        break;
      default:
        throw createHttpError("Unsupported text transformation");
    }

    return { action: input.action, result };
  }
};
