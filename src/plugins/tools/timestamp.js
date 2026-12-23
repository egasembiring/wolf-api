const createHttpError = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

export default {
  name: "timestamp",
  category: "tools",
  description: "Convert a Unix timestamp to an ISO 8601 date",
  method: ["GET"],
  params: {
    value: { type: "number", required: true, description: "Unix timestamp value" },
    unit: {
      type: "string",
      default: "seconds",
      enum: ["seconds", "milliseconds"],
      description: "Timestamp unit"
    }
  },
  execute: async (_req, _res, { input }) => {
    const milliseconds = input.unit === "seconds" ? input.value * 1000 : input.value;
    const date = new Date(milliseconds);
    if (!Number.isFinite(milliseconds) || Number.isNaN(date.getTime())) {
      throw createHttpError("Parameter 'value' is outside the supported date range");
    }

    return {
      iso: date.toISOString(),
      unix_seconds: Math.floor(milliseconds / 1000),
      unix_milliseconds: milliseconds
    };
  }
};
