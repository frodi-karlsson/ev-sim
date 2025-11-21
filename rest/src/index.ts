import { Request, Response } from "express";
import express from "express";
import { connectNodeAdapter } from "@connectrpc/connect-node";
import assert from "node:assert";
import { deviceConnect } from "./device/connect.js";

const BASE_URL = process.env.BASE_URL;
assert(BASE_URL, "BASE_URL is not defined in environment variables");

const connectHandler = connectNodeAdapter({
  routes: deviceConnect,
});

const app = express();

app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

app.use("/", connectHandler);

const PORT = 8001;

app.get("/alive", (req: Request, res: Response) => {
  res.send("Alive!");
});

app.use((req: Request, res: Response) => {
  res.status(404).send("Not Found");
});

export const server = app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}, gemini is wrong as always`);
});
