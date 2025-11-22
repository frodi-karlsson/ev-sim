import { DescMessage, Message, MessageShape } from "@bufbuild/protobuf";
import { createValidator, Validator } from "@bufbuild/protovalidate";
import { reportValidation } from "../error.js";
import { HandlerContext } from "@connectrpc/connect";
import { Saved } from "../db.model.js";

export type RawInner<T extends Message<string>> = Omit<
  T,
  keyof Message<string>
>;
export type Raw<T extends Message<string>> = {
  [K in keyof RawInner<T>]: RawInner<T>[K] extends Message<string>
    ? Raw<RawInner<T>[K]>
    : RawInner<T>[K];
};

export function toRaw<T extends Message<string>>(msg: T): Raw<T> {
  const { $typeName: _1, $unknown: _2, ...raw } = msg;
  return Object.fromEntries(
    Object.entries(raw).map(([k, v]) => {
      if (typeof v === "object" && "$typeName" in v && "$unknown" in v) {
        return [k, toRaw(v as Message)];
      }
      return [k, v];
    }),
  ) as Raw<T>;
}

export function toUnsaved<T extends Record<any, any>>(
  saved: Saved<T>,
): Omit<T, "id"> {
  const { id: _id, ...unsaved } = saved;
  return unsaved;
}

function assertValid<Desc extends DescMessage>(
  validator: Validator,
  schema: Desc,
  message: MessageShape<Desc>,
  context: HandlerContext,
): void {
  const result = validator.validate(schema, message);
  if (result.kind != "valid") {
    reportValidation(result.error, context);
  }
}

export function createBetterValidator(): Validator & {
  assertValid<Desc extends DescMessage>(
    schema: Desc,
    message: MessageShape<Desc>,
    context: HandlerContext,
  ): void;
} {
  const validator = createValidator();
  return {
    ...validator,
    assertValid: assertValid.bind(null, validator),
  };
}
