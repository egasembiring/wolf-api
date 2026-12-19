import { randomInt } from "node:crypto";
import { isIP } from "node:net";
import { createHttpError, fetchJson } from "../shared/provider.js";

const endpoint = (name, description, params, execute, options = {}) => ({
  name,
  category: "info",
  description,
  method: ["GET", "POST"],
  params,
  cache: options.cache ?? 60,
  timeout: options.timeout ?? 10_000,
  execute
});
const requiredText = (key) => ({ [key]: { type: "string", required: true } });
const queryUrl = (base, values) => {
  const url = new URL(base);
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  return url.toString();
};
const validCoordinates = (latitude, longitude) => {
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw createHttpError("Latitude or longitude is outside the valid range");
  }
};
const parseDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return date.toISOString().slice(0, 10) === value ? date : null;
};
const emojis = ["😀", "😎", "🥳", "🌿", "🌻", "🌙", "⭐", "🍀", "🎈", "🧩", "🐳", "🦊", "🍉", "☕", "🎧"];
const translateText = async (text, from, to, signal) => {
  if (text.length > 500) throw createHttpError("Text must be 500 characters or fewer");
  const data = await fetchJson(queryUrl("https://api.mymemory.translated.net/get", {
    q: text,
    langpair: `${from}|${to}`
  }), { signal, source: "MyMemory" });
  if (data.responseStatus !== 200 || typeof data.responseData?.translatedText !== "string") {
    throw createHttpError("Translation provider could not translate this text", 502);
  }
  return { translated_text: data.responseData.translatedText, from, to, source: "MyMemory" };
};

export default [
  endpoint("prayer-times", "Get Islamic prayer times for a city and country from Aladhan.", {
    city: { type: "string", required: true },
    country: { type: "string", required: true },
    method: { type: "number", min: 0, max: 15 }
  }, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://api.aladhan.com/v1/timingsByCity", {
      city: input.city, country: input.country, method: input.method
    }), { signal, source: "Aladhan" });
    if (data.code !== 200 || !data.data?.timings) throw createHttpError("Prayer-time provider returned invalid data", 502);
    return { date: data.data.date?.readable, timezone: data.data.meta?.timezone, timings: data.data.timings, source: "Aladhan" };
  }, { cache: 300 }),
  endpoint("hijri-date", "Convert a Gregorian date to the Hijri calendar using Aladhan.", {
    date: { type: "string", required: true }
  }, async (_req, _res, { input, signal }) => {
    const date = parseDate(input.date);
    if (!date) throw createHttpError("Date must be a valid YYYY-MM-DD value");
    const compact = input.date.split("-").reverse().join("-");
    const data = await fetchJson(`https://api.aladhan.com/v1/gToH/${compact}`, { signal, source: "Aladhan" });
    const hijri = data.data?.hijri;
    if (data.code !== 200 || !hijri) throw createHttpError("Calendar provider returned invalid data", 502);
    return { gregorian: input.date, hijri: { date: hijri.date, day: hijri.day, month: hijri.month?.en, year: hijri.year } };
  }, { cache: 86_400 }),
  endpoint("quran-chapter", "Get metadata for a Quran chapter from Quran.com.", {
    chapter: { type: "number", required: true, min: 1, max: 114 }
  }, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(`https://api.quran.com/api/v4/chapters/${input.chapter}?language=en`, { signal, source: "Quran.com" });
    if (!data.chapter) throw createHttpError("Quran provider returned invalid chapter data", 502);
    return { chapter: data.chapter, source: "Quran.com" };
  }, { cache: 86_400 }),
  endpoint("quran-surah", "Get a full Quran surah in Arabic with an Indonesian translation or tafsir edition.", {
    chapter: { type: "number", required: true, min: 1, max: 114 },
    edition: {
      type: "string",
      default: "id.indonesian",
      enum: ["id.indonesian", "id.jalalayn", "en.sahih"]
    }
  }, async (_req, _res, { input, signal }) => {
    const url = `https://api.alquran.cloud/v1/surah/${input.chapter}/editions/quran-uthmani,${encodeURIComponent(input.edition)}`;
    const response = await fetchJson(url, { signal, source: "Al Quran Cloud" });
    if (response.code !== 200 || !Array.isArray(response.data) || response.data.length !== 2) {
      throw createHttpError("Quran provider returned invalid chapter data", 502);
    }
    const [arabic, edition] = response.data;
    if (
      !Array.isArray(arabic?.ayahs) ||
      !Array.isArray(edition?.ayahs) ||
      arabic.ayahs.length === 0 ||
      arabic.ayahs.length !== edition.ayahs.length
    ) {
      throw createHttpError("Quran provider returned invalid chapter data", 502);
    }
    return {
      chapter: {
        number: arabic.number,
        name_arabic: arabic.name,
        name: arabic.englishName,
        translation: arabic.englishNameTranslation,
        revelation_type: arabic.revelationType,
        verse_count: arabic.numberOfAyahs
      },
      edition: edition.edition?.identifier ?? input.edition,
      ayahs: arabic.ayahs.map((ayah, index) => ({
        verse: ayah.numberInSurah,
        arabic: ayah.text,
        text: edition.ayahs[index].text
      })),
      source: "Al Quran Cloud"
    };
  }, { cache: 86_400 }),
  endpoint("quran-random", "Get a random Quran verse from Quran.com.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://api.quran.com/api/v4/verses/random?language=en&fields=text_uthmani", {
      signal, source: "Quran.com"
    });
    if (!data.verse) throw createHttpError("Quran provider returned invalid verse data", 502);
    return { verse: data.verse, source: "Quran.com" };
  }, { cache: 30 }),
  endpoint("earthquake-latest", "Get the latest earthquake bulletin published by Indonesia's BMKG.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json", { signal, source: "BMKG" });
    const quake = data.Infogempa?.gempa;
    if (!quake) throw createHttpError("BMKG returned invalid earthquake data", 502);
    return { earthquake: quake, source: "BMKG" };
  }, { cache: 60 }),
  endpoint("earthquake-recent", "Get the latest significant earthquakes listed by Indonesia's BMKG.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json", { signal, source: "BMKG" });
    const earthquakes = data.Infogempa?.gempa;
    if (!Array.isArray(earthquakes)) throw createHttpError("BMKG returned invalid earthquake data", 502);
    return { total: earthquakes.length, earthquakes, source: "BMKG" };
  }, { cache: 120 }),
  endpoint("advice", "Get a short general-purpose advice slip.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://api.adviceslip.com/advice", { signal, source: "Advice Slip" });
    if (!data.slip?.advice) throw createHttpError("Advice provider returned invalid data", 502);
    return { id: data.slip.id, advice: data.slip.advice, source: "Advice Slip" };
  }, { cache: 60 }),
  endpoint("dictionary", "Look up an English word definition using DictionaryAPI.", requiredText("word"), async (_req, _res, { input, signal }) => {
    const word = input.word.trim();
    if (!/^[\p{L}'-]{1,80}$/u.test(word)) throw createHttpError("Word must contain only letters, apostrophes, or hyphens");
    const data = await fetchJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
      signal, source: "DictionaryAPI"
    });
    return { entries: data.map((entry) => ({ word: entry.word, phonetic: entry.phonetic, meanings: entry.meanings })), source: "DictionaryAPI" };
  }, { cache: 86_400 }),
  endpoint("meal-random", "Get a random recipe from TheMealDB.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://www.themealdb.com/api/json/v1/1/random.php", { signal, source: "TheMealDB" });
    return { meal: data.meals?.[0] ?? null, source: "TheMealDB" };
  }, { cache: 300 }),
  endpoint("meal-search", "Search TheMealDB recipes by meal name.", requiredText("name"), async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://www.themealdb.com/api/json/v1/1/search.php", { s: input.name }), { signal, source: "TheMealDB" });
    return { meals: data.meals ?? [], total: data.meals?.length ?? 0, source: "TheMealDB" };
  }, { cache: 300 }),
  endpoint("meal-ingredient", "Find recipes containing one ingredient from TheMealDB.", requiredText("ingredient"), async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://www.themealdb.com/api/json/v1/1/filter.php", { i: input.ingredient }), { signal, source: "TheMealDB" });
    return { meals: data.meals ?? [], total: data.meals?.length ?? 0, source: "TheMealDB" };
  }, { cache: 300 }),
  endpoint("meal-categories", "List recipe categories from TheMealDB.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://www.themealdb.com/api/json/v1/1/categories.php", { signal, source: "TheMealDB" });
    return { categories: data.categories ?? [], source: "TheMealDB" };
  }, { cache: 86_400 }),
  endpoint("meal-area", "Find recipes from a cuisine area using TheMealDB.", requiredText("area"), async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://www.themealdb.com/api/json/v1/1/filter.php", { a: input.area }), { signal, source: "TheMealDB" });
    return { meals: data.meals ?? [], total: data.meals?.length ?? 0, source: "TheMealDB" };
  }, { cache: 300 }),
  endpoint("random-user", "Generate a synthetic user profile for testing and sample data.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://randomuser.me/api/?inc=name,login,location,picture&noinfo", { signal, source: "Random User" });
    if (!data.results?.[0]) throw createHttpError("Random User provider returned invalid data", 502);
    return { user: data.results[0], synthetic: true, source: "Random User" };
  }, { cache: 30 }),
  endpoint("number-fact", "Get a trivia fact about an integer from Numbers API.", {
    number: { type: "number", required: true, min: -1_000_000, max: 1_000_000 }
  }, async (_req, _res, { input, signal }) => {
    if (!Number.isSafeInteger(input.number)) throw createHttpError("'number' must be an integer");
    const data = await fetchJson(`https://numbersapi.com/${input.number}/trivia?json`, { signal, source: "Numbers API" });
    return { number: input.number, fact: data.text, source: "Numbers API" };
  }, { cache: 86_400 }),
  endpoint("chuck-norris", "Get a random joke from the Chuck Norris API.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://api.chucknorris.io/jokes/random", { signal, source: "Chuck Norris API" });
    if (!data.value) throw createHttpError("Joke provider returned invalid data", 502);
    return { joke: data.value, source: "Chuck Norris API" };
  }, { cache: 30 }),
  endpoint("fox", "Get a random fox image URL from RandomFox.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://randomfox.ca/floof/", { signal, source: "RandomFox" });
    let image;
    try { image = new URL(data.image); } catch { throw createHttpError("Image provider returned an invalid link", 502); }
    if (image.protocol !== "https:" || image.hostname !== "randomfox.ca") throw createHttpError("Image provider returned an invalid link", 502);
    return { image_url: image.toString(), source: "RandomFox" };
  }, { cache: 30 }),
  endpoint("duck", "Get a random duck image URL from random-d.uk.", {}, async (_req, _res, { signal }) => {
    const data = await fetchJson("https://random-d.uk/api/v2/random", { signal, source: "random-d.uk" });
    let image;
    try { image = new URL(data.url); } catch { throw createHttpError("Image provider returned an invalid link", 502); }
    if (image.protocol !== "https:" || image.hostname !== "random-d.uk") throw createHttpError("Image provider returned an invalid link", 502);
    return { image_url: image.toString(), source: "random-d.uk" };
  }, { cache: 30 }),
  endpoint("ip-lookup", "Look up public IP address metadata using ipapi.co.", requiredText("ip"), async (_req, _res, { input, signal }) => {
    const ip = input.ip.trim();
    if (!isIP(ip)) throw createHttpError("Provide a valid IPv4 or IPv6 address");
    const data = await fetchJson(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, { signal, source: "ipapi.co" });
    if (data.error) throw createHttpError("IP lookup provider rejected the address", 404);
    return { ip: data.ip, city: data.city, region: data.region, country: data.country_name, timezone: data.timezone, org: data.org };
  }, { cache: 3600 }),
  endpoint("timezone", "Get the current time for an IANA timezone from TimeAPI.", requiredText("timezone"), async (_req, _res, { input, signal }) => {
    if (!/^[A-Za-z_+-]+(?:\/[A-Za-z0-9_+-]+)+$/.test(input.timezone)) throw createHttpError("Provide a valid IANA timezone such as Asia/Jakarta");
    const data = await fetchJson(queryUrl("https://timeapi.io/api/Time/current/zone", { timeZone: input.timezone }), {
      signal, source: "TimeAPI"
    });
    return { timezone: input.timezone, date_time: data.dateTime, day_of_week: data.dayOfWeek, time: data.time, source: "TimeAPI" };
  }, { cache: 30 }),
  endpoint("translate", "Translate short text via MyMemory; do not submit private or sensitive text.", {
    text: { type: "string", required: true },
    from: { type: "string", required: true },
    to: { type: "string", required: true }
  }, async (_req, _res, { input, signal }) => {
    if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(input.from) || !/^[a-z]{2}(?:-[A-Z]{2})?$/.test(input.to)) {
      throw createHttpError("Text must be 500 characters or fewer and language codes must be valid");
    }
    return translateText(input.text, input.from, input.to, signal);
  }, { cache: 60 }),
  endpoint("air-quality", "Get current air-quality measurements from Open-Meteo.", {
    latitude: { type: "number", required: true, min: -90, max: 90 },
    longitude: { type: "number", required: true, min: -180, max: 180 }
  }, async (_req, _res, { input, signal }) => {
    validCoordinates(input.latitude, input.longitude);
    const data = await fetchJson(queryUrl("https://air-quality-api.open-meteo.com/v1/air-quality", {
      latitude: input.latitude, longitude: input.longitude,
      current: "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone"
    }), { signal, source: "Open-Meteo" });
    return { current: data.current, units: data.current_units, attribution: { name: "Open-Meteo", license: "CC BY 4.0" } };
  }, { cache: 300 }),
  endpoint("weather-forecast", "Get a daily weather forecast from Open-Meteo.", {
    latitude: { type: "number", required: true, min: -90, max: 90 },
    longitude: { type: "number", required: true, min: -180, max: 180 },
    days: { type: "number", min: 1, max: 7 }
  }, async (_req, _res, { input, signal }) => {
    validCoordinates(input.latitude, input.longitude);
    const data = await fetchJson(queryUrl("https://api.open-meteo.com/v1/forecast", {
      latitude: input.latitude, longitude: input.longitude,
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      forecast_days: input.days ?? 3,
      timezone: "auto"
    }), { signal, source: "Open-Meteo" });
    return { timezone: data.timezone, daily: data.daily, units: data.daily_units, attribution: { name: "Open-Meteo", license: "CC BY 4.0" } };
  }, { cache: 300 }),
  endpoint("geocode", "Search for a place name using Open-Meteo Geocoding.", requiredText("name"), async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://geocoding-api.open-meteo.com/v1/search", {
      name: input.name, count: 5, language: "en", format: "json"
    }), { signal, source: "Open-Meteo Geocoding" });
    return { results: (data.results ?? []).map(({ id, name, latitude, longitude, country, admin1, timezone }) => ({ id, name, latitude, longitude, country, region: admin1, timezone })) };
  }, { cache: 86_400 }),
  endpoint("weekday", "Get the weekday and day-of-year for an ISO date.", {
    date: { type: "string" }
  }, async (_req, _res, { input }) => {
    const value = input.date ?? new Date().toISOString().slice(0, 10);
    const date = parseDate(value);
    if (!date) throw createHttpError("Date must be a valid YYYY-MM-DD value");
    const start = Date.UTC(date.getUTCFullYear(), 0, 1);
    return { date: value, weekday: date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }), day_of_year: Math.floor((date.getTime() - start) / 86_400_000) + 1 };
  }),
  endpoint("moon-phase", "Estimate the moon phase for a date (approximate calculation).", {
    date: { type: "string" }
  }, async (_req, _res, { input }) => {
    const value = input.date ?? new Date().toISOString().slice(0, 10);
    const date = parseDate(value);
    if (!date) throw createHttpError("Date must be a valid YYYY-MM-DD value");
    const lunarMonth = 29.530588853;
    const referenceNewMoon = Date.UTC(2000, 0, 6, 18, 14);
    const age = ((date.getTime() - referenceNewMoon) / 86_400_000 % lunarMonth + lunarMonth) % lunarMonth;
    const phaseIndex = Math.floor(age / lunarMonth * 8 + 0.5) % 8;
    const phases = ["new moon", "waxing crescent", "first quarter", "waxing gibbous", "full moon", "waning gibbous", "last quarter", "waning crescent"];
    return { date: value, phase: phases[phaseIndex], lunar_age_days: Number(age.toFixed(2)), approximate: true };
  }),
  endpoint("date-info", "Return calendar details for a valid ISO date.", {
    date: { type: "string" }
  }, async (_req, _res, { input }) => {
    const value = input.date ?? new Date().toISOString().slice(0, 10);
    const date = parseDate(value);
    if (!date) throw createHttpError("Date must be a valid YYYY-MM-DD value");
    const year = date.getUTCFullYear();
    return { date: value, weekday: date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }), month: date.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }), day: date.getUTCDate(), year, leap_year: new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 };
  }),
  endpoint("age", "Calculate age in completed years from a birth date.", {
    birthdate: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const birthdate = parseDate(input.birthdate);
    if (!birthdate || birthdate > new Date()) throw createHttpError("Birthdate must be a valid past YYYY-MM-DD date");
    const today = new Date();
    let age = today.getUTCFullYear() - birthdate.getUTCFullYear();
    const beforeBirthday = today.getUTCMonth() < birthdate.getUTCMonth() ||
      (today.getUTCMonth() === birthdate.getUTCMonth() && today.getUTCDate() < birthdate.getUTCDate());
    if (beforeBirthday) age--;
    return { age, birthdate: input.birthdate };
  }),
  endpoint("random-emoji", "Pick a random emoji for a bot response.", {}, async () => ({ emoji: emojis[randomInt(emojis.length)] }), { cache: 0 }),
  endpoint("server-time", "Get the API server's current UTC time and Unix timestamp.", {}, async () => {
    const now = new Date();
    return { iso: now.toISOString(), unix_seconds: Math.floor(now.getTime() / 1000), unix_milliseconds: now.getTime() };
  }, { cache: 0 })
];
