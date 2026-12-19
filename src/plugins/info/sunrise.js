import {
  fetchJson,
  createHttpError,
  isValidIsoDate
} from "../shared/provider.js";

export default {
  name: "sunrise",
  category: "info",
  description: "Get sunrise and sunset times for coordinates",
  method: ["GET"],
  cache: 3600,
  params: {
    latitude: { type: "number", required: true, min: -90, max: 90 },
    longitude: { type: "number", required: true, min: -180, max: 180 },
    date: {
      type: "string",
      default: "today",
      description: "today or an ISO date (YYYY-MM-DD)"
    }
  },
  execute: async (_req, _res, { input, signal }) => {
    if (input.date !== "today" && !isValidIsoDate(input.date)) {
      throw createHttpError("Parameter 'date' must be today or a valid ISO date");
    }

    const url = new URL("https://api.sunrise-sunset.org/json");
    url.searchParams.set("lat", String(input.latitude));
    url.searchParams.set("lng", String(input.longitude));
    url.searchParams.set("date", input.date);
    url.searchParams.set("formatted", "0");

    const data = await fetchJson(url, { signal, source: "Sunrise-Sunset.org" });
    if (data?.status !== "OK" || !data?.results) {
      throw createHttpError("Sunrise-Sunset.org returned an invalid response", 502);
    }
    return {
      date: input.date,
      coordinates: { latitude: input.latitude, longitude: input.longitude },
      times: data.results,
      time_zone: "UTC",
      source: "Sunrise-Sunset.org"
    };
  }
};
