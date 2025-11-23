import { Request, Response } from "express";
import express from "express";
import { connectNodeAdapter } from "@connectrpc/connect-node";
import assert from "node:assert";
import { deviceConnect } from "./device/connect.js";
import { baseLogger } from "./log.js";
import { traceInterceptor } from "./interceptors/loggerInterceptor.js";
import { createEnvDeviceStore } from "./device/remoteDb.js";
import { Server } from "node:http";

async function main(): Promise<void> {
  const BASE_URL = process.env.BASE_URL;
  assert(BASE_URL, "BASE_URL is not defined in environment variables");

  await using store = await createEnvDeviceStore();

  const connectHandler = connectNodeAdapter({
    routes: (router) => deviceConnect(router, store),
    interceptors: [traceInterceptor],
  });

  const app = express();

  app.use("/", connectHandler);

  const PORT = 8001;

  app.get("/alive", (_req: Request, res: Response) => {
    res.send("Alive!");
  });

  app.use((_req: Request, res: Response) => {
    res.status(404).send("Not Found");
  });

  let serverInstance: Server;
  await new Promise<void>((resolve, reject) => {
    serverInstance = app.listen(PORT, "0.0.0.0", (err) => {
      if (err) {
        baseLogger.error(err);
        return reject(err);
      }
      baseLogger.info(`Server listening on port ${PORT}`);
      // Do NOT resolve yet, as resolving would exit the 'await using' scope.
    });

    // 3. Keep Server Alive & Wait for Shutdown Signal

    // Handle OS signals (Ctrl+C, nodemon restart)
    const shutdown = () => {
      baseLogger.warn("Received shutdown signal. Closing server...");
      // Gracefully stop the HTTP server first
      serverInstance.close(() => {
        baseLogger.info("HTTP server closed.");
        resolve(); // Now resolve the promise, allowing the function to exit.
      });
    };

    process.on("SIGINT", shutdown); // Ctrl+C
    process.on("SIGTERM", shutdown); // nodemon / Docker stop
  });
}

main().catch((error) => {
  baseLogger.error(`Server crashed with error: ${error}`);
  process.exit(1);
});
