import { create } from "@bufbuild/protobuf";
import { Device, DeviceSchema } from "./proto/devices/v1/device_pb.js";
import { Raw } from "./util/rpc.js";
import { HandlerContext } from "@connectrpc/connect";
import { UUID } from "node:crypto";

export function mockDevice(opt?: Partial<Raw<Device>>): Device {
  return create(DeviceSchema, {
    name: "device-123",
    description: "A sample device",
    charge: 85,
    isCharging: true,
    latitude: 37.7749,
    longitude: -122.4194,
    ...opt,
  });
}

export function mockHandlerContext(
  opt?: Partial<HandlerContext>,
): HandlerContext {
  return {
    values: new Map(),
    ...opt,
  } as any;
}

export function mockUUID(seed = 0): UUID {
  return `00000000-0000-0000-0000-${(seed + 1).toString().padStart(12, "0")}`;
}
