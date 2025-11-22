import {
  CompilationError,
  RuntimeError,
  ValidationError,
} from "@bufbuild/protovalidate";
import { Code, ConnectError, HandlerContext } from "@connectrpc/connect";
import { loggerFor } from "./log.js";

export function reportConnect(
  message: string,
  ctx: HandlerContext,
  code: Code = Code.Internal,
): void {
  const error = new ConnectError(message, code);
  loggerFor(ctx).error(error);
  throw error;
}

export function reportValidation(
  validationError: ValidationError | CompilationError | RuntimeError,
  ctx: HandlerContext,
): void {
  if (validationError instanceof ValidationError) {
    const violations = validationError.violations
      .map((v) => v.toString())
      .join("; ");
    reportConnect(`Validation Error: ${violations}`, ctx, Code.InvalidArgument);
    return;
  }
  reportConnect(
    `Validation Error: ${validationError.message}`,
    ctx,
    Code.InvalidArgument,
  );
}
