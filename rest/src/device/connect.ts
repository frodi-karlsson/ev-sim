import { ConnectRouter } from "@connectrpc/connect";
import { DeviceServiceImpl } from "./device.service.js";
import { DeviceService } from "../proto/devices/v1/device_pb.js";
import { DeviceStore } from "./remoteDb.js";

export const deviceConnect = (router: ConnectRouter, store: DeviceStore) => {
  router.service(DeviceService, new DeviceServiceImpl(store), {
    jsonOptions: {
      ignoreUnknownFields: true,
      alwaysEmitImplicit: true,
    },
  });
};
