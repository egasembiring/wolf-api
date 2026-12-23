import { randomUUID } from "node:crypto";

export default {
  name: "uuid",
  category: "tools",
  description: "Generate cryptographically secure UUID v4 identifiers",
  method: ["GET"],
  params: {
    count: {
      type: "number",
      min: 1,
      max: 20,
      default: 1,
      description: "Number of UUIDs to generate (1-20)"
    }
  },
  execute: async (_req, _res, { input }) => ({
    uuids: Array.from({ length: input.count }, () => randomUUID())
  })
};
