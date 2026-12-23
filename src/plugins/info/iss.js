import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "iss",
  category: "info",
  description: "Get the current International Space Station position",
  method: ["GET"],
  cache: 15,
  params: {},
  execute: async (_req, _res, { signal }) => {
    const data = await fetchJson(
      "https://api.wheretheiss.at/v1/satellites/25544",
      { signal, source: "Where the ISS at?" }
    );
    if (!Number.isFinite(data?.latitude) || !Number.isFinite(data?.longitude)) {
      throw createHttpError("ISS provider returned an invalid position", 502);
    }
    return {
      latitude: data.latitude,
      longitude: data.longitude,
      altitude_km: data.altitude,
      velocity_kmh: data.velocity,
      visibility: data.visibility,
      timestamp: data.timestamp,
      source: "Where the ISS at?"
    };
  }
};
