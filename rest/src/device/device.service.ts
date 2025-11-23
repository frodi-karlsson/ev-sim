import {
  DeleteDeviceRequest,
  DeleteDeviceRequestSchema,
  DeleteDeviceResponse,
  DeleteDeviceResponseSchema,
  DeviceService,
  GetDeviceRequest,
  GetDeviceRequestSchema,
  HealthCheckRequest,
  HealthCheckResponse,
  HealthCheckResponseSchema,
  SavedDevice,
  SavedDeviceSchema,
  SaveDeviceRequest,
  SaveDeviceRequestSchema,
  UpdateDeviceRequest,
  WatchDeviceRequest,
  WatchDeviceRequestSchema,
  WatchDeviceResponse,
  WatchDeviceResponseSchema,
  WatchDevicesRequest,
  WatchDevicesRequestSchema,
  WatchDevicesResponse,
  WatchDevicesResponseSchema,
} from "../proto/devices/v1/device_pb.js";
import {
  Code,
  ConnectError,
  HandlerContext,
  ServiceImpl,
} from "@connectrpc/connect";
import { create } from "@bufbuild/protobuf";
import { createBetterValidator, toRaw } from "../util/rpc.js";
import { reportConnect } from "../error.js";
import { loggerFor } from "../log.js";
import { DeviceStore } from "./remoteDb.js";

export class DeviceServiceImpl implements ServiceImpl<typeof DeviceService> {
  private validator = createBetterValidator();

  constructor(private store: DeviceStore) {}

  async getDevice(
    request: GetDeviceRequest,
    context: HandlerContext,
  ): Promise<SavedDevice> {
    this.validator.assertValid(GetDeviceRequestSchema, request, context);
    const dbDevice = await this.store.getById(request.id);
    if (!dbDevice) {
      reportConnect(
        `Device with id ${request.id} not found`,
        context,
        Code.NotFound,
      );
    }
    return create(SavedDeviceSchema, dbDevice);
  }

  async *watchDevice(
    request: WatchDeviceRequest,
    context: HandlerContext,
  ): AsyncIterable<WatchDeviceResponse> {
    this.validator.assertValid(WatchDeviceRequestSchema, request, context);

    while (!context.signal.aborted) {
      try {
        const device = await this.store.getById(request.id);

        if (!device) {
          reportConnect(
            `Device with id ${request.id} not found`,
            context,
            Code.NotFound,
          );
        }
        yield create(WatchDeviceResponseSchema, {
          device: create(SavedDeviceSchema, device),
        });
      } catch (err) {
        if (err instanceof ConnectError) throw err;
        reportConnect(
          `Error watching device with id ${request.id}: ${(err as Error).message}`,
          context,
          Code.Internal,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  async *watchDevices(
    request: WatchDevicesRequest,
    context: HandlerContext,
  ): AsyncIterable<WatchDevicesResponse> {
    this.validator.assertValid(WatchDevicesRequestSchema, request, context);

    while (!context.signal.aborted) {
      try {
        const devices = await this.store.getAll();

        yield create(WatchDevicesResponseSchema, {
          devices: devices.map((d) => create(SavedDeviceSchema, d)),
        });
      } catch (err) {
        if (err instanceof ConnectError) throw err;
        reportConnect(
          `Error watching devices: ${(err as Error).message}`,
          context,
          Code.Internal,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  async saveDevice(
    request: SaveDeviceRequest,
    context: HandlerContext,
  ): Promise<SavedDevice> {
    this.validator.assertValid(SaveDeviceRequestSchema, request, context);
    const saved = await this.store.insert({ ...request.device });
    loggerFor(context).info(
      {
        device: saved,
      },
      `Saved device ${saved.id}`,
    );
    return create(SavedDeviceSchema, saved);
  }

  private deepMerge<T extends Record<any, any>, U extends Record<any, any>>(
    a: T,
    b: U,
  ): T & U {
    const result: T & U = { ...a } as T & U;
    for (const key in b) {
      if (
        b[key] &&
        typeof b[key] === "object" &&
        !Array.isArray(b[key]) &&
        key in a &&
        typeof a[key] === "object" &&
        !Array.isArray(a[key])
      ) {
        result[key] = this.deepMerge(a[key], b[key]);
      } else {
        result[key] = b[key];
      }
    }
    return result;
  }

  async updateDevice(
    request: UpdateDeviceRequest,
    context: HandlerContext,
  ): Promise<SavedDevice> {
    const { id, device } = request;

    const old = await this.store.getById(id);
    if (!old) {
      reportConnect(`Device with id ${id} not found`, context, Code.NotFound);
    }

    const merged = this.deepMerge(old, toRaw(device));
    loggerFor(context).info(
      {
        patch: device,
        merged: merged,
      },
      `Updated device: ${id}`,
    );

    const targetSaved = create(SavedDeviceSchema, merged);
    this.validator.assertValid(SavedDeviceSchema, targetSaved, context);

    await this.store.update(id, merged);
    return targetSaved;
  }

  async deleteDevice(
    request: DeleteDeviceRequest,
    context: HandlerContext,
  ): Promise<DeleteDeviceResponse> {
    this.validator.assertValid(DeleteDeviceRequestSchema, request, context);
    const deleted = await this.store.delete(request.id);
    if (!deleted) {
      reportConnect(
        `Device with id ${request.id} not found`,
        context,
        Code.NotFound,
      );
    }

    return create(DeleteDeviceResponseSchema);
  }

  async healthCheck(
    _request: HealthCheckRequest,
    context: HandlerContext,
  ): Promise<HealthCheckResponse> {
    loggerFor(context).info("Health check OK");
    return create(HealthCheckResponseSchema);
  }
}
