import { ConnectRouter } from "@connectrpc/connect";
import { DeviceServiceImpl } from "./device.service.js";
import { DeviceService } from "../proto/devices/v1/device_pb.js";
import { InMemoryDB } from "../inmemoryDb.js";

export const deviceConnect = (router: ConnectRouter) => {
  router.service(DeviceService, new DeviceServiceImpl(new InMemoryDB()), {
    jsonOptions: {
      ignoreUnknownFields: true,
      alwaysEmitImplicit: true,
    },
  });
};
