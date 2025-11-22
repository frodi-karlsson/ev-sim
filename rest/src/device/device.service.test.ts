import { describe, test, expect, beforeEach, vi } from "vitest";
import { InMemoryDB } from "../inmemoryDb.js";
import { DeviceServiceImpl } from "./device.service.js";
import { DB } from "../db.model.js";
import { create } from "@bufbuild/protobuf";
import {
  Device,
  GetDeviceRequest,
  GetDeviceRequestSchema,
  SaveDeviceRequest,
  SaveDeviceRequestSchema,
  UpdateDeviceRequest,
  UpdateDeviceRequestSchema,
} from "../proto/devices/v1/device_pb.js";
import { Raw } from "../util/rpc.js";
import { mockDevice, mockHandlerContext } from "../mocks.js";
import { Code } from "@connectrpc/connect";

describe("DeviceService", () => {
  let mockDb: DB<Raw<Device>>;
  let deviceResource: DeviceServiceImpl;

  beforeEach(() => {
    mockDb = new InMemoryDB<Device>();
    deviceResource = new DeviceServiceImpl(mockDb);
  });

  describe("getDevice", () => {
    test("should get existing device", async () => {
      vi.spyOn(mockDb, "newId").mockReturnValue("1");
      await deviceResource.saveDevice(
        save(
          mockDevice({
            description: "This device exists",
          }),
        ),
        mockHandlerContext(),
      );

      const device = await deviceResource.getDevice(
        get("1"),
        mockHandlerContext(),
      );

      expect(device.description).toBe("This device exists");
    });

    test("should throw ConnectError if device does not exist", async () => {
      await expect(
        deviceResource.getDevice(get("non-existent-id"), mockHandlerContext()),
      ).rejects.toEqual(
        expect.objectContaining({
          code: Code.NotFound,
          message: expect.stringContaining("not found"),
        }),
      );
    });
  });

  const invalidUpdates = [
    { name: 12345 as any },
    { description: true as any },
    { location: { latitude: "invalid" as any, longitude: 13.21 } },
    { location: { latitude: 100.0, longitude: 13.21 } }, // Invalid latitude
    { location: { latitude: 55.73, longitude: -200.0 } }, // Invalid longitude
    { charge: { level: -10 } },
    { charge: { level: 10, isCharging: "yes" as any } },
    { name: "A".repeat(300) }, // Exceeds max length
    { description: "D".repeat(1000) }, // Exceeds max length
  ];

  describe("updateDevice", () => {
    test("should update existing device", async () => {
      vi.spyOn(mockDb, "newId").mockReturnValue("2");
      const ctx = mockHandlerContext();
      await deviceResource.saveDevice(
        save(
          mockDevice({
            name: "Old Device Name",
          }),
        ),
        ctx,
      );

      const updatedDevice = await deviceResource.updateDevice(
        update("2", { name: "New Device Name" }),
        ctx,
      );
      const fetchedDevice = await deviceResource.getDevice(get("2"), ctx);

      expect(updatedDevice.name).toBe("New Device Name");
      expect(fetchedDevice.name).toBe("New Device Name");
    });

    test("should throw ConnectError 404 if updating non-existent device", async () => {
      const ctx = mockHandlerContext();
      await expect(
        deviceResource.updateDevice(
          update("non-existent-id", { name: "Name" }),
          ctx,
        ),
      ).rejects.toEqual(
        expect.objectContaining({
          code: Code.NotFound,
          message: expect.stringContaining("not found"),
        }),
      );
    });

    test("should strip unknown fields silently", async () => {
      const ctx = mockHandlerContext();
      vi.spyOn(mockDb, "newId").mockReturnValue("2");
      await deviceResource.saveDevice(
        save(
          mockDevice({
            name: "Device for Silent Strip Update",
          }),
        ),
        ctx,
      );
      await expect(
        deviceResource.updateDevice(
          // @ts-expect-error Testing invalid input
          update("2", { invalidField: "Invalid" }),
          ctx,
        ),
      ).resolves.not.toMatchObject({
        invalidField: "Invalid",
      });
    });

    test.each(invalidUpdates)(
      "should throw ConnectError 400 for invalid update %o",
      async (invalidUpdate) => {
        const ctx = mockHandlerContext();
        vi.spyOn(mockDb, "newId").mockReturnValue("2");
        await deviceResource.saveDevice(
          save(
            mockDevice({
              name: "Device for invalid Update",
            }),
          ),
          ctx,
        );

        await expect(
          deviceResource.updateDevice(update("2", invalidUpdate as any), ctx),
        ).rejects.toMatchObject({
          code: Code.InvalidArgument,
        });
      },
    );
  });

  const invalidSaves = invalidUpdates.map((u) => mockDevice(u));

  describe("saveDevice", () => {
    test("should save a new device", async () => {
      const device = await deviceResource.saveDevice(
        save(
          mockDevice({
            name: "Device 3",
            description: "This is device 3",
          }),
        ),
        mockHandlerContext(),
      );

      expect(device).toMatchObject({
        id: expect.any(String),
        name: "Device 3",
        description: "This is device 3",
      });
    });

    test.each(invalidSaves)(
      "should throw ConnectError 400 on invalid save %o",
      async (invalidSave) => {
        const ctx = mockHandlerContext();
        vi.spyOn(mockDb, "newId").mockReturnValue("2");
        await expect(
          deviceResource.saveDevice(save(invalidSave), ctx),
        ).rejects.toMatchObject({
          code: Code.InvalidArgument,
        });
      },
    );
  });
});

function get(id: string): GetDeviceRequest {
  return create(GetDeviceRequestSchema, { id });
}

function update(id: string, device: Raw<Device>): UpdateDeviceRequest {
  return create(UpdateDeviceRequestSchema, { id, device });
}

function save(device: Raw<Device>): SaveDeviceRequest {
  return create(SaveDeviceRequestSchema, { device });
}
