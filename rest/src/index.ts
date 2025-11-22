import { Request, Response } from "express";
import express from "express";
import { connectNodeAdapter } from "@connectrpc/connect-node";
import assert from "node:assert";
import { deviceConnect } from "./device/connect.js";
import { baseLogger } from "./log.js";
import { traceInterceptor } from "./interceptors/loggerInterceptor.js";

const BASE_URL = process.env.BASE_URL;
assert(BASE_URL, "BASE_URL is not defined in environment variables");

const connectHandler = connectNodeAdapter({
  routes: deviceConnect,
  interceptors: [traceInterceptor],
});

const app = express();

app.use("/", connectHandler);

const PORT = 8001;

app.get("/alive", (_req: Request, res: Response) => {
  res.send("Alive!");
});

app.use((req: Request, res: Response) => {
  res.status(404).send("Not Found");
});

export const server = app.listen(PORT, (err) => {
  if (err) {
    baseLogger.error(err);
    return;
  }
  baseLogger.info(`Server listening on port ${PORT}`);
});
