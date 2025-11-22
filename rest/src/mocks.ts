import { create } from "@bufbuild/protobuf";
import {
  Device,
  DeviceSchema,
  Coordinates,
  CoordinatesSchema,
  Charge,
  ChargeSchema,
} from "./proto/devices/v1/device_pb.js";
import { Raw } from "./util/rpc.js";
import { HandlerContext } from "@connectrpc/connect";

export function mockDevice(opt?: Partial<Raw<Device>>): Device {
  return create(DeviceSchema, {
    name: "device-123",
    description: "A sample device",
    ...opt,
    charge: mockCharge(opt?.charge),
    location: mockCoordinates(opt?.location),
  });
}

export function mockCoordinates(opt?: Partial<Raw<Coordinates>>): Coordinates {
  return create(CoordinatesSchema, {
    latitude: 55.73,
    longitude: 13.21,
    ...opt,
  });
}

export function mockCharge(opt?: Partial<Raw<Charge>>): Charge {
  return create(ChargeSchema, {
    level: 50,
    isCharging: false,
    ...opt,
  });
}

export function mockHandlerContext(): HandlerContext {
  return {
    values: new Map(),
  } as any;
}
