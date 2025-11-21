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
  UpdateDeviceRequestSchema,
} from "../proto/devices/v1/device_pb.js";
import { DB } from "../db.model.js";
import { Code, ConnectError, ServiceImpl } from "@connectrpc/connect";
import { create, merge } from "@bufbuild/protobuf";
import { createBetterValidator, Raw, toRaw } from "../util/rpc.js";
import { createValidator } from "@bufbuild/protovalidate";

export class DeviceServiceImpl implements ServiceImpl<typeof DeviceService> {
  private validator = createBetterValidator();
  constructor(private db: DB<Raw<Device>>) {}

  async getDevice(request: GetDeviceRequest): Promise<SavedDevice> {
    this.validator.assertValid(GetDeviceRequestSchema, request);
    const dbDevice = await this.db.getById(request.id);
    if (!dbDevice) {
      throw new ConnectError(
        `Device with id ${request.id} not found`,
        Code.NotFound,
      );
    }
    return create(SavedDeviceSchema, dbDevice);
  }

  async saveDevice(request: SaveDeviceRequest): Promise<SavedDevice> {
    this.validator.assertValid(SaveDeviceRequestSchema, request);
    const {
      device: { $typeName: _1, $unknown: _2, ...device },
    } = request;
    const dbDevice = await this.db.save(device);
    return create(SavedDeviceSchema, dbDevice);
  }

  async updateDevice(request: UpdateDeviceRequest): Promise<SavedDevice> {
    this.validator.assertValid(UpdateDeviceRequestSchema, request);
    const { id, device } = request;

    const old = await this.db.getById(id);
    if (!old) {
      throw new ConnectError(`Device with id ${id} not found`, Code.NotFound);
    }

    const target = create(SavedDeviceSchema, old);

    merge(
      SavedDeviceSchema,
      target,
      create(SavedDeviceSchema, {
        ...toRaw(device),
        id,
      }),
    );

    const saved = await this.db.update(id, target);
    return create(SavedDeviceSchema, saved);
  }

  async deleteDevice(
    request: DeleteDeviceRequest,
  ): Promise<DeleteDeviceResponse> {
    this.validator.assertValid(DeleteDeviceRequestSchema, request);
    const deleted = await this.db.delete(request.id);
    if (!deleted) {
      throw new ConnectError(
        `Device with id ${request.id} not found`,
        Code.NotFound,
      );
    }

    return create(DeleteDeviceResponseSchema);
  }

  async healthCheck(
    _request: HealthCheckRequest,
  ): Promise<HealthCheckResponse> {
    console.log("Health check OK");
    return create(HealthCheckResponseSchema);
  }
}
