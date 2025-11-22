import { createContextKey, Interceptor } from "@connectrpc/connect";
import { baseLogger } from "../log.js";

function generateTraceId() {
  return (
    Math.random().toString(36).substring(2, 15) +
    Math.random().toString(36).substring(2, 15)
  );
}

export const loggerContextKey = createContextKey(null, {
  description: "Child logger with traceId",
});

export const traceInterceptor: Interceptor = (next) => async (req) => {
  const traceId = generateTraceId();
  const logger = baseLogger.child({
    traceId,
    method: req.method.name,
    url: req.url,
  });
  req.contextValues.set(loggerContextKey, logger);

  logger.info(`Received request for ${req.method} ${req.url}`);

  const start = Date.now();
  const res = await next(req);

  const duration = Date.now() - start;
  logger.info(
    `Completed request for ${req.method} ${req.url} in ${duration}ms`,
  );

  return res;
};
