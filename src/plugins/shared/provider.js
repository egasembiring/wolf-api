import { safeFetch } from "../../function.js";

export const createHttpError = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

export const fetchJson = async (
  url,
  { signal, timeoutMs = 10_000, headers = {}, method = "GET", body, source = "Provider" } = {}
) => {
  let response;
  try {
    response = await safeFetch(
      url,
      {
        method,
        ...(body === undefined ? {} : { body }),
        signal,
        redirect: "error",
        headers: { Accept: "application/json", ...headers }
      },
      timeoutMs
    );
  } catch (error) {
    if (error?.name === "AbortError" || /timed out/i.test(error?.message || "")) {
      throw error;
    }
    throw createHttpError(`${source} is unavailable`, 502);
  }
  if (!response.ok) {
    if (response.status === 404) {
      throw createHttpError(`${source} did not find the requested resource`, 404);
    }
    if (response.status === 429) {
      throw createHttpError(`${source} is rate-limited`, 503);
    }
    throw createHttpError(`${source} is unavailable`, 502);
  }

  try {
    return await response.json();
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw createHttpError(`${source} returned an invalid response`, 502);
  }
};

export const isValidIsoDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
