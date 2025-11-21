import { DescMessage, Message, MessageShape } from "@bufbuild/protobuf";
import { createValidator, Validator } from "@bufbuild/protovalidate";
import { Code, ConnectError } from "@connectrpc/connect";

export type Raw<T extends Message<string>> = Omit<T, keyof Message<string>>;

export function toRaw<T extends Message<string>>(msg: T): Raw<T> {
  const { $typeName: _1, $unknown: _2, ...raw } = msg;
  return raw;
}

export class ValidationError extends ConnectError {
  constructor(public violations: readonly { message: string }[]) {
    super(
      `Validation failed: ${violations.map((i) => i.message).join(", ")}`,
      Code.InvalidArgument,
    );
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

function assertValid<Desc extends DescMessage>(
  validator: Validator,
  schema: Desc,
  message: MessageShape<Desc>,
): void {
  const result = validator.validate(schema, message);
  if (result.kind != "valid") {
    throw new ValidationError(result.violations);
  }
}

export function createBetterValidator(): Validator & {
  assertValid<Desc extends DescMessage>(
    schema: Desc,
    message: MessageShape<Desc>,
  ): void;
} {
  const validator = createValidator();
  return {
    ...validator,
    assertValid: assertValid.bind(null, validator),
  };
}
