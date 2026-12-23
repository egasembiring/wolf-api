import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "exchange",
  category: "info",
  description: "Get the latest public exchange rate between two currencies",
  method: ["GET"],
  cache: 3600,
  params: {
    base: {
      type: "string",
      default: "USD",
      description: "Three-letter base currency code"
    },
    target: {
      type: "string",
      default: "IDR",
      description: "Three-letter target currency code"
    }
  },
  execute: async (_req, _res, { input, signal }) => {
    const base = input.base.toUpperCase();
    const target = input.target.toUpperCase();
    if (!/^[A-Z]{3}$/.test(base) || !/^[A-Z]{3}$/.test(target)) {
      throw createHttpError("Currency codes must contain three letters");
    }

    const data = await fetchJson(
      `https://open.er-api.com/v6/latest/${base}`,
      { signal, source: "Open ER-API" }
    );
    const rate = data?.rates?.[target];
    if (data?.result !== "success" || !Number.isFinite(rate)) {
      throw createHttpError("Currency pair was not found", 404);
    }
    return {
      base,
      target,
      rate,
      updated_at: data.time_last_update_utc || null,
      source: "open.er-api.com"
    };
  }
};
