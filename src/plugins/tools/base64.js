const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const BASE64_PATTERN =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export default {
  name: "base64",
  category: "tools",
  description: "Encode or decode UTF-8 text with Base64",
  method: ["GET", "POST"],
  params: {
    text: {
      type: "string",
      required: true,
      description: "Text or Base64 value (up to 64 KiB)"
    },
    action: {
      type: "string",
      default: "encode",
      enum: ["encode", "decode"],
      description: "Choose encode or decode"
    }
  },
  execute: async (_req, _res, { input }) => {
    if (Buffer.byteLength(input.text, "utf8") > 65_536) {
      throw createHttpError("Parameter 'text' must be 64 KiB or fewer", 400);
    }

    if (input.action === "encode") {
      return {
        action: "encode",
        result: Buffer.from(input.text, "utf8").toString("base64")
      };
    }

    if (!BASE64_PATTERN.test(input.text)) {
      throw createHttpError("Parameter 'text' must be valid Base64", 400);
    }

    const bytes = Buffer.from(input.text, "base64");
    if (bytes.toString("base64") !== input.text) {
      throw createHttpError("Parameter 'text' must be valid Base64", 400);
    }

    let decoded;
    try {
      decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw createHttpError("Decoded Base64 must contain valid UTF-8 text", 400);
    }

    return { action: "decode", result: decoded };
  }
};
