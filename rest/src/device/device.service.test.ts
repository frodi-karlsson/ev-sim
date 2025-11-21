import { describe, test, expect, beforeEach, vi } from "vitest";
import { InMemoryDB } from "../inmemoryDb.js";
import { DeviceServiceImpl } from "./device.service.js";
import { DB } from "../db.model.js";
import { create } from "@bufbuild/protobuf";
import {
  Device,
  GetDeviceRequestSchema,
  SaveDeviceRequestSchema,
  UpdateDeviceRequestSchema,
} from "../proto/devices/v1/device_pb.js";
import { Raw } from "../util/rpc.js";

describe("DeviceService", () => {
  let mockDb: DB<Raw<Device>>;
  let deviceResource: DeviceServiceImpl;

  beforeEach(() => {
    mockDb = new InMemoryDB<Device>();
    vi.spyOn(mockDb, "newId").mockReturnValue("1");
    mockDb.save({ name: "Device 1", description: "This is device 1" });
    deviceResource = new DeviceServiceImpl(mockDb);
  });

  test("should get a device", async () => {
    const device = await deviceResource.getDevice(
      create(GetDeviceRequestSchema, { id: "1" }),
    );

    expect(device).toMatchObject({
      id: "1",
      name: "Device 1",
      description: "This is device 1",
    });
  });

  test("should put a device", async () => {
    const device = await deviceResource.updateDevice(
      create(UpdateDeviceRequestSchema, {
        id: "1",
        device: {
          name: "Device 2",
          description: "This is device 2",
        },
      }),
    );

    expect(device).toMatchObject({
      id: "1",
      name: "Device 2",
      description: "This is device 2",
    });
  });

  test("should save a new device", async () => {
    const device = await deviceResource.saveDevice(
      create(SaveDeviceRequestSchema, {
        device: {
          name: "Device 3",
          description: "This is device 3",
        },
      }),
    );

    expect(device).toMatchObject({
      id: "1",
      name: "Device 3",
      description: "This is device 3",
    });
  });
});
