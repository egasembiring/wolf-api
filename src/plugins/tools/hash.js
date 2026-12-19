import { createHash } from "node:crypto";

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

export default {
  name: "hash",
  category: "tools",
  description: "Create a SHA-256 or SHA-512 digest from text",
  method: ["GET", "POST"],
  params: {
    text: {
      type: "string",
      required: true,
      description: "Text to hash (up to 64 KiB)"
    },
    algorithm: {
      type: "string",
      default: "sha256",
      enum: ["sha256", "sha512"],
      description: "Digest algorithm"
    }
  },
  execute: async (_req, _res, { input }) => {
    if (Buffer.byteLength(input.text, "utf8") > 65_536) {
      throw createHttpError("Parameter 'text' must be 64 KiB or fewer", 400);
    }

    return {
      algorithm: input.algorithm,
      digest: createHash(input.algorithm).update(input.text, "utf8").digest("hex")
    };
  }
};
