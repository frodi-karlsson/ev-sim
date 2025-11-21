import { Request } from "express";

export function mockRequest(opt?: Partial<Request>): Request {
  return {
    method: "GET",
    url: "/",
    headers: {},
    ...opt,
  } as Request;
}
