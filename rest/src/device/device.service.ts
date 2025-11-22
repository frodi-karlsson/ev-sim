import {
  DeleteDeviceRequest,
  DeleteDeviceRequestSchema,
  DeleteDeviceResponse,
  DeleteDeviceResponseSchema,
  Device,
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
} from "../proto/devices/v1/device_pb.js";
import { DB } from "../db.model.js";
import { Code, HandlerContext, ServiceImpl } from "@connectrpc/connect";
import { create } from "@bufbuild/protobuf";
import { createBetterValidator, Raw, toRaw } from "../util/rpc.js";
import { reportConnect } from "../error.js";
import { baseLogger, loggerFor } from "../log.js";

export class DeviceServiceImpl implements ServiceImpl<typeof DeviceService> {
  private validator = createBetterValidator();
  constructor(private db: DB<Raw<Device>>) {}

  async getDevice(
    request: GetDeviceRequest,
    context: HandlerContext,
  ): Promise<SavedDevice> {
    this.validator.assertValid(GetDeviceRequestSchema, request, context);
    const dbDevice = await this.db.getById(request.id);
    if (!dbDevice) {
      reportConnect(
        `Device with id ${request.id} not found`,
        context,
        Code.NotFound,
      );
    }
    return create(SavedDeviceSchema, dbDevice);
  }

  async saveDevice(
    request: SaveDeviceRequest,
    context: HandlerContext,
  ): Promise<SavedDevice> {
    this.validator.assertValid(SaveDeviceRequestSchema, request, context);
    const dbDevice = await this.db.save(toRaw(request.device));
    return create(SavedDeviceSchema, dbDevice);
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
        result[key] = this.deepMerge(
          a[key] as Record<string, unknown>,
          b[key] as Record<string, unknown>,
        ) as any;
      } else {
        result[key] = b[key] as any;
      }
    }
    return result;
  }

  async updateDevice(
    request: UpdateDeviceRequest,
    context: HandlerContext,
  ): Promise<SavedDevice> {
    const { id, device } = request;

    const old = await this.db.getById(id);
    if (!old) {
      reportConnect(`Device with id ${id} not found`, context, Code.NotFound);
    }

    const merged = this.deepMerge(old, toRaw(device));

    const targetSaved = create(SavedDeviceSchema, merged);
    this.validator.assertValid(SavedDeviceSchema, targetSaved, context);

    await this.db.update(id, targetSaved);
    return targetSaved;
  }

  async deleteDevice(
    request: DeleteDeviceRequest,
    context: HandlerContext,
  ): Promise<DeleteDeviceResponse> {
    this.validator.assertValid(DeleteDeviceRequestSchema, request, context);
    const deleted = await this.db.delete(request.id);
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
    baseLogger.debug("Health check OK");
    loggerFor(context).debug("Health check");
    return create(HealthCheckResponseSchema);
  }
}
