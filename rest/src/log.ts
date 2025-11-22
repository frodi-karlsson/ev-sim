import { HandlerContext } from "@connectrpc/connect";
import pino from "pino";
import { loggerContextKey } from "./interceptors/loggerInterceptor.js";

export const baseLogger = pino({
  level: process.env.LOG_LEVEL || "info", // Set minimum log level from environment variable
  formatters: {},
  transport:
    process.env.NODE_ENV !== "production"
      ? {
          target: "pino-pretty",
          options: {
            colorize: true,
          },
        }
      : undefined,
});

export function loggerFor(context: HandlerContext): pino.Logger {
  const logger = context.values.get(loggerContextKey);
  if (!logger) {
    return baseLogger;
  }
  return logger;
}
