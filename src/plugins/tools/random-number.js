import { randomInt } from "node:crypto";

const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "random-number",
  category: "tools",
  description: "Generate a cryptographically secure integer in a range",
  method: ["GET"],
  params: {
    min: { type: "number", required: true, min: -1_000_000_000 },
    max: { type: "number", required: true, max: 1_000_000_000 }
  },
  execute: async (_req, _res, { input }) => {
    if (
      !Number.isSafeInteger(input.min) ||
      !Number.isSafeInteger(input.max) ||
      input.min > input.max
    ) {
      throw createHttpError("Parameters 'min' and 'max' must be ordered integers");
    }
    return { min: input.min, max: input.max, number: randomInt(input.min, input.max + 1) };
  }
};
