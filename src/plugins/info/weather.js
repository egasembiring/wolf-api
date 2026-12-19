import { safeFetch } from "../../function.js";

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

export default {
  name: "weather",
  category: "info",
  description: "Get current weather for geographic coordinates via Open-Meteo",
  method: ["GET"],
  cache: 300,
  timeout: 12_000,
  params: {
    latitude: {
      type: "number",
      required: true,
      min: -90,
      max: 90,
      description: "Latitude from -90 to 90"
    },
    longitude: {
      type: "number",
      required: true,
      min: -180,
      max: 180,
      description: "Longitude from -180 to 180"
    },
    temperature_unit: {
      type: "string",
      default: "celsius",
      enum: ["celsius", "fahrenheit"],
      description: "Temperature unit"
    },
    timezone: {
      type: "string",
      default: "auto",
      description: "IANA timezone or auto"
    }
  },
  execute: async (_req, _res, { input, signal }) => {
    if (input.timezone.length > 128) {
      throw createHttpError("Parameter 'timezone' is too long", 400);
    }
    if (input.timezone !== "auto") {
      try {
        new Intl.DateTimeFormat("en", { timeZone: input.timezone }).format();
      } catch {
        throw createHttpError("Parameter 'timezone' must be a valid IANA timezone", 400);
      }
    }

    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.searchParams.set("latitude", String(input.latitude));
    url.searchParams.set("longitude", String(input.longitude));
    url.searchParams.set(
      "current",
      "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m"
    );
    url.searchParams.set("temperature_unit", input.temperature_unit);
    url.searchParams.set("timezone", input.timezone);

    const response = await safeFetch(
      url,
      { signal, redirect: "error", headers: { Accept: "application/json" } },
      10_000
    );
    if (!response.ok) {
      throw createHttpError("Weather provider is unavailable", 502);
    }

    const data = await response.json();
    if (!data?.current || !data?.current_units) {
      throw createHttpError("Weather provider returned an invalid response", 502);
    }

    return {
      coordinates: {
        latitude: data.latitude,
        longitude: data.longitude
      },
      timezone: data.timezone,
      current: data.current,
      units: data.current_units,
      attribution: {
        name: "Open-Meteo",
        url: "https://open-meteo.com/",
        license: "CC BY 4.0",
        license_url: "https://creativecommons.org/licenses/by/4.0/"
      }
    };
  }
};
