import { sendError } from "../function.js";

export const errorHandler = (error, req, res, next) => {
  if (res.destroyed) {
    return;
  }
  if (res.headersSent) {
    return next(error);
  }

  const isTimeout =
    error?.name === "AbortError" || /timed out/i.test(error?.message || "");
  const errorStatus = error?.statusCode;
  const statusCode = isTimeout
    ? 504
    : Number.isInteger(errorStatus) && errorStatus >= 400 && errorStatus <= 599
      ? errorStatus
      : 500;
  let message = error?.message || "Request failed";
  if (statusCode === 504) {
    message = "Request execution timed out";
  } else if (statusCode === 502) {
    message = "Upstream service unavailable";
  } else if (statusCode >= 500) {
    message = "Internal Server Error";
  }

  if (statusCode >= 500) {
    console.error(`[API Error] ${req.method} ${req.path} (${statusCode})`);
  }
  return sendError(res, message, statusCode);
};
