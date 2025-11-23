import {
  describe,
  test,
  expect,
  vi,
  beforeAll,
  afterEach,
  afterAll,
} from "vitest";
import { DeviceServiceImpl } from "./device.service.js";
import * as dbModule from "../db/db.js";
import { create } from "@bufbuild/protobuf";
import {
  Device,
  GetDeviceRequest,
  GetDeviceRequestSchema,
  PartialDevice,
  SaveDeviceRequest,
  SaveDeviceRequestSchema,
  UpdateDeviceRequest,
  UpdateDeviceRequestSchema,
  WatchDeviceRequestSchema,
  WatchDevicesRequestSchema,
} from "../proto/devices/v1/device_pb.js";
import { Raw } from "../util/rpc.js";
import { mockDevice, mockHandlerContext, mockUUID } from "../mocks.js";
import { Code } from "@connectrpc/connect";
import { createTestDeviceStore, DeviceStore } from "./remoteDb.js";
import { UUID } from "node:crypto";
import { baseLogger } from "../log.js";

describe("DeviceService", async () => {
  let deviceResource: DeviceServiceImpl;
  let store: DeviceStore;
  const basicUuid = mockUUID();

  beforeAll(async () => {
    baseLogger.info("Running beforeAll hook");
    store = await createTestDeviceStore();
    baseLogger.info("Created store");
    deviceResource = new DeviceServiceImpl(store);
  });

  afterAll(async () => {
    await store[Symbol.asyncDispose]();
  });

  afterEach(async () => {
    await store.delete(basicUuid);
  });

  describe("getDevice", () => {
    test("should get existing device", async () => {
      vi.spyOn(dbModule, "uuid").mockReturnValue(basicUuid);
      const { id } = await deviceResource.saveDevice(
        save(
          mockDevice({
            description: "This device exists",
          }),
        ),
        mockHandlerContext(),
      );

      const device = await deviceResource.getDevice(
        get(id as UUID),
        mockHandlerContext(),
      );

      expect(device.description).toBe("This device exists");
    });

    test("should throw ConnectError if device does not exist", async () => {
      await expect(
        deviceResource.getDevice(get(mockUUID(123)), mockHandlerContext()),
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
    { latitude: "invalid" as any, longitude: 13.21 },
    { latitude: 100.0, longitude: 13.21 }, // Invalid latitude
    { latitude: 55.73, longitude: -200.0 }, // Invalid longitude
    { charge: -10 },
    { charge: 10, isCharging: "yes" as any },
    { name: "A".repeat(300) }, // Exceeds max length
    { description: "D".repeat(1000) }, // Exceeds max length
  ];

  describe("updateDevice", () => {
    test("should update existing device", async () => {
      vi.spyOn(dbModule, "uuid").mockReturnValue(basicUuid);
      const ctx = mockHandlerContext();
      const { id } = await deviceResource.saveDevice(
        save(
          mockDevice({
            name: "Old Device Name",
          }),
        ),
        ctx,
      );

      const updatedDevice = await deviceResource.updateDevice(
        update(id as UUID, { name: "New Device Name" }),
        ctx,
      );
      const fetchedDevice = await deviceResource.getDevice(
        get(id as UUID),
        ctx,
      );

      expect(updatedDevice.name).toBe("New Device Name");
      expect(fetchedDevice.name).toBe("New Device Name");
    });

    test("should throw ConnectError 404 if updating non-existent device", async () => {
      const ctx = mockHandlerContext();
      await expect(
        deviceResource.updateDevice(
          update(mockUUID(123), { name: "Name" }),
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
      vi.spyOn(dbModule, "uuid").mockReturnValue(basicUuid);
      const { id } = await deviceResource.saveDevice(
        save(
          mockDevice({
            name: "Device for Silent Strip Update",
          }),
        ),
        ctx,
      );
      await expect(
        deviceResource.updateDevice(
          update(
            id as UUID,
            // @ts-expect-error Testing invalid input
            { invalidField: "Invalid" },
          ),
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
        vi.spyOn(dbModule, "uuid").mockReturnValue(basicUuid);
        const { id } = await deviceResource.saveDevice(
          save(
            mockDevice({
              name: "Device for invalid Update",
            }),
          ),
          ctx,
        );

        await expect(
          deviceResource.updateDevice(
            update(id as UUID, invalidUpdate as any),
            ctx,
          ),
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
        vi.spyOn(dbModule, "uuid").mockReturnValue(basicUuid);
        await expect(
          deviceResource.saveDevice(save(invalidSave), ctx),
        ).rejects.toMatchObject({
          code: Code.InvalidArgument,
        });
      },
    );
  });

  describe("watchDevice", () => {
    test("should stream device updates", async () => {
      vi.spyOn(dbModule, "uuid").mockReturnValue(basicUuid);
      const controller = new AbortController();
      const ctx = mockHandlerContext({
        signal: controller.signal,
      });

      const { id } = await deviceResource.saveDevice(
        save(mockDevice({ name: "Initial Name" })),
        ctx,
      );

      const stream = deviceResource
        .watchDevice(create(WatchDeviceRequestSchema, { id }), ctx)
        [Symbol.asyncIterator]();

      const firstResult = await stream.next();
      expect(firstResult.value?.device?.name).toBe("Initial Name");

      // 3. Update Device
      await deviceResource.updateDevice(
        update(id as UUID, { name: "Updated Name" }),
        ctx,
      );

      vi.useFakeTimers();
      const secondResultPromise = stream.next();
      await vi.advanceTimersByTimeAsync(1100);
      const secondResult = await secondResultPromise;
      vi.useRealTimers();

      expect(secondResult.value?.device?.name).toBe("Updated Name");

      // Cleanup
      controller.abort();
    });

    test("should throw NotFound for missing device", async () => {
      const controller = new AbortController();
      const ctx = mockHandlerContext({ signal: controller.signal });

      const stream = deviceResource
        .watchDevice(
          create(WatchDeviceRequestSchema, { id: mockUUID(999) }),
          ctx,
        )
        [Symbol.asyncIterator]();

      await expect(stream.next()).rejects.toMatchObject({
        code: Code.NotFound,
      });

      controller.abort();
    });
  });

  describe("watchDevices", () => {
    test("should stream all devices and updates", async () => {
      const controller = new AbortController();
      const ctx = mockHandlerContext({ signal: controller.signal });

      const id1 = mockUUID(101);
      const id2 = mockUUID(102);
      vi.spyOn(dbModule, "uuid")
        .mockReturnValueOnce(id1)
        .mockReturnValueOnce(id2);

      await deviceResource.saveDevice(
        save(mockDevice({ name: "Car A", latitude: 10, longitude: 10 })),
        ctx,
      );
      await deviceResource.saveDevice(
        save(mockDevice({ name: "Car B", latitude: 20, longitude: 20 })),
        ctx,
      );

      const stream = deviceResource
        .watchDevices(create(WatchDevicesRequestSchema, {}), ctx)
        [Symbol.asyncIterator]();

      const firstResult = await stream.next();
      const devices = firstResult.value?.devices || [];

      const carA = devices.find((d) => d.name === "Car A");
      const carB = devices.find((d) => d.name === "Car B");

      expect(carA).toBeDefined();
      expect(carB).toBeDefined();
      expect(carA?.latitude).toBe(10);

      const id3 = mockUUID(103);
      vi.spyOn(dbModule, "uuid").mockReturnValue(id3);

      await deviceResource.saveDevice(
        save(mockDevice({ name: "Car C", latitude: 30, longitude: 30 })),
        ctx,
      );

      vi.useFakeTimers();
      const secondResultPromise = stream.next();
      await vi.advanceTimersByTimeAsync(1100);
      const secondResult = await secondResultPromise;
      vi.useRealTimers();

      const newDevices = secondResult.value?.devices || [];
      expect(newDevices.find((d) => d.name === "Car C")).toBeDefined();
      expect(newDevices.length).toBeGreaterThanOrEqual(3);

      controller.abort();

      await store.delete(id1);
      await store.delete(id2);
      await store.delete(id3);
    });
  });
});

function get(id: UUID): GetDeviceRequest {
  return create(GetDeviceRequestSchema, { id });
}

function update(id: UUID, device: Raw<PartialDevice>): UpdateDeviceRequest {
  return create(UpdateDeviceRequestSchema, { id, device });
}

function save(device: Raw<Device>): SaveDeviceRequest {
  return create(SaveDeviceRequestSchema, { device });
}
