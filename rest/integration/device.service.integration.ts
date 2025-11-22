import { describe, test, expect } from "vitest";
import assert from "node:assert";
import { Axios, AxiosResponse } from "axios";
import { Device, SavedDevice } from "../src/proto/devices/v1/device_pb.js";
import { Raw } from "../src/util/rpc.js";
import { mockDevice } from "../src/mocks.js";

const BASE_URL = process.env.BASE_URL;
assert(!!BASE_URL, "BASE_URL is not defined in environment variables");
assert(BASE_URL.startsWith("http"), "BASE_URL must have http(s) protocol");

const client = new Axios({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  transformResponse: [
    (data) => {
      if (!data) return data;
      try {
        return JSON.parse(data);
      } catch {
        return data;
      }
    },
  ],
});

const SERVICE_BASE = "devices.v1.DeviceService";
async function callRpc<Req, Res>(
  url: string,
  data?: Req,
): Promise<AxiosResponse<Res>> {
  return await client.post<Res>(
    `${SERVICE_BASE}/${url}`,
    data ? JSON.stringify(data) : undefined,
  );
}

describe("integration devices.v1.DeviceService", () => {
  test("should return 404 for GetDevice 1", async () => {
    const res = await callRpc<{ id: string }, SavedDevice>("GetDevice", {
      id: "1",
    });

    expect(res.status).toBe(404);
  });

  test("should return 404 for DeleteDevice 1", async () => {
    const res = await callRpc<{ id: string }, {}>("DeleteDevice", { id: "1" });

    expect(res.status).toBe(404);
  });

  test("should return 200 for GetDevice :id after SaveDevice", async () => {
    const putRes = await callRpc<{ device: Raw<Device> }, SavedDevice>(
      "SaveDevice",
      {
        device: {
          name: "Test Device",
          description: "I'm a test device",
          charge: {
            isCharging: false,
            level: 75,
          },
          location: {
            latitude: 37.7749,
            longitude: -122.4194,
          },
        },
      },
    );

    const savedDevice = putRes.data;

    try {
      expect(putRes.status).toBe(200);

      expect(savedDevice).toMatchObject<Raw<Device>>({
        name: "Test Device",
        description: "I'm a test device",
      });

      const getRes = await callRpc<{ id: string }, SavedDevice>("GetDevice", {
        id: savedDevice.id,
      });
      expect(getRes.status).toBe(200);

      const device = getRes.data;
      expect(device).toMatchObject<Raw<Device>>({
        name: "Test Device",
        description: "I'm a test device",
      });
    } finally {
      await callRpc<{ id: string }, {}>("DeleteDevice", { id: savedDevice.id });
    }
  });

  test("should return device updated with UpdateDevice from GetDevice", async () => {
    const putRes = await callRpc<{ device: Raw<Device> }, SavedDevice>(
      "SaveDevice",
      {
        device: {
          name: "Test Device",
          description: "I'm a test device",
          location: {
            latitude: 37.7749,
            longitude: -122.4194,
          },
          charge: {
            isCharging: false,
            level: 75,
          },
        },
      },
    );

    const savedDevice = putRes.data;
    expect(savedDevice).toMatchObject<Raw<Device>>({
      name: "Test Device",
      description: "I'm a test device",
      location: {
        latitude: 37.7749,
        longitude: -122.4194,
      },
      charge: {
        isCharging: false,
        level: 75,
      },
    });

    try {
      expect(putRes.status).toBe(200);
      const patchRes = await callRpc<
        { id: string; device: Partial<Raw<Device>> },
        SavedDevice
      >("UpdateDevice", {
        id: savedDevice.id,
        device: {
          name: "Updated Test Device",
        },
      });
      expect(patchRes.status).toBe(200);
      expect(patchRes.data).toMatchObject<Raw<Device>>({
        name: "Updated Test Device",
        description: "I'm a test device",
      });

      const getRes = await callRpc<{ id: string }, SavedDevice>("GetDevice", {
        id: savedDevice.id,
      });
      expect(getRes.status).toBe(200);

      const device = getRes.data;
      expect(device).toMatchObject<Raw<Device>>({
        name: "Updated Test Device",
        description: "I'm a test device",
        location: {
          latitude: 37.7749,
          longitude: -122.4194,
        },
        charge: {
          isCharging: false,
          level: 75,
        },
      });
    } finally {
      await callRpc<{ id: string }, {}>("DeleteDevice", { id: savedDevice.id });
    }
  });

  test("should return 404 for GetDevice after DeleteDevice", async () => {
    const putRes = await callRpc<{ device: Raw<Device> }, SavedDevice>(
      "SaveDevice",
      {
        device: {
          name: "Test Device",
          description: "I'm a test device",
          charge: {
            isCharging: false,
            level: 75,
          },
          location: {
            latitude: 37.7749,
            longitude: -122.4194,
          },
        },
      },
    );

    const savedDevice = putRes.data;

    const deleteRes = await callRpc<{ id: string }, {}>("DeleteDevice", {
      id: savedDevice.id,
    });
    expect(deleteRes.status).toBe(200);

    const getRes = await callRpc<{ id: string }, SavedDevice>("GetDevice", {
      id: savedDevice.id,
    });
    expect(getRes.status).toBe(404);
  });

  test("should return 200 for SaveDevice with missing description", async () => {
    const res = await callRpc<{ device: Raw<Device> }, SavedDevice>(
      "SaveDevice",
      {
        device: {
          name: "Test Device",
          charge: {
            isCharging: false,
            level: 75,
          },
          location: {
            latitude: 37.7749,
            longitude: -122.4194,
          },
        },
      },
    );
    expect(res.status).toBe(200);
    expect(res.data).toStrictEqual<Raw<SavedDevice>>({
      id: expect.any(String),
      name: "Test Device",
      charge: {
        level: 75,
        isCharging: false,
      },
      location: {
        latitude: 37.7749,
        longitude: -122.4194,
      },
    });
  });

  const invalidUpdateDeviceTests: {
    testName: string;
    device: any;
  }[] = [
    {
      testName: "name wrong type",
      device: {
        name: 123,
        charge: {
          isCharging: false,
          level: 75,
        },
        location: {
          latitude: 37.7749,
          longitude: -122.4194,
        },
      },
    },
    {
      testName: "description wrong type",
      device: {
        name: "Test Device",
        description: 456,
        charge: {
          isCharging: false,
          level: 75,
        },
        location: {
          latitude: 37.7749,
          longitude: -122.4194,
        },
      },
    },
    {
      testName: "too long name",
      device: {
        name: "T".repeat(300),
        charge: {
          isCharging: false,
          level: 75,
        },
        location: {
          latitude: 37.7749,
          longitude: -122.4194,
        },
      },
    },
    {
      testName: "too long description",
      device: {
        name: "Test Device",
        description: "D".repeat(1001),
        charge: {
          isCharging: false,
          level: 75,
        },
        location: {
          latitude: 37.7749,
          longitude: -122.4194,
        },
      },
    },
  ];

  const invalidSaveDeviceTests: {
    testName: string;
    device: any;
  }[] = [
    {
      testName: "missing name",
      device: {
        description: "I'm a test device",
        charge: {
          isCharging: false,
          level: 75,
        },
        location: {
          latitude: 37.7749,
          longitude: -122.4194,
        },
      },
    },
    ...invalidUpdateDeviceTests,
  ];

  test.each(invalidSaveDeviceTests)(
    "should return 400 for SaveDevice with malformed device: $testName",
    async ({ device }) => {
      const res = await callRpc<{ device: Raw<Device> }, SavedDevice>(
        "SaveDevice",
        {
          device,
        },
      );
      expect(res.status).toBe(400);
    },
  );

  test.each(invalidUpdateDeviceTests)(
    "should return 400 for UpdateDevice with malformed device: $testName",
    async ({ device }) => {
      const validDevice = await callRpc<{ device: Raw<Device> }, SavedDevice>(
        "SaveDevice",
        {
          device: {
            name: "Valid Device",
            description: "I'm valid",
            charge: {
              isCharging: false,
              level: 75,
            },
            location: {
              latitude: 37.7749,
              longitude: -122.4194,
            },
          },
        },
      );

      const res = await callRpc<
        { id: string; device: Partial<Raw<Device>> },
        SavedDevice
      >("UpdateDevice", {
        id: validDevice.data.id,
        device,
      });

      await callRpc<{ id: string }, {}>("DeleteDevice", {
        id: validDevice.data.id,
      });
      expect(res.status).toBe(400);
    },
  );

  const partialUpdateTests: {
    testName: string;
    original?: Partial<Raw<Device>>;
    patch: any;
  }[] = [
    {
      testName: "no name or description",
      patch: {
        charge: {
          isCharging: false,
          level: 75,
        },
        location: {
          latitude: 37.7749,
          longitude: -122.4194,
        },
      },
    },
    {
      testName: "only name",
      patch: {
        name: "Partially Updated Device",
      },
    },
    {
      testName: "partial charge only",
      patch: {
        charge: {
          level: 90,
        },
      },
    },
  ];

  test.each(partialUpdateTests)(
    "should return 200 for UpdateDevice partial update: $testName",
    async ({ patch, original }) => {
      const putRes = await callRpc<{ device: Raw<Device> }, SavedDevice>(
        "SaveDevice",
        {
          device: mockDevice(original),
        },
      );
      const savedDevice = putRes.data;

      try {
        expect(putRes.status).toBe(200);

        const patchRes = await callRpc<
          { id: string; device: Partial<Raw<Device>> },
          SavedDevice
        >("UpdateDevice", {
          id: savedDevice.id,
          device: patch,
        });
        expect(patchRes.status).toBe(200);

        const getRes = await callRpc<{ id: string }, SavedDevice>("GetDevice", {
          id: savedDevice.id,
        });
        expect(getRes.status).toBe(200);

        const device = getRes.data;
        for (const key in patch) {
          expect((device as any)[key]).toMatchObject((patch as any)[key]);
        }
      } finally {
        await callRpc<{ id: string }, {}>("DeleteDevice", {
          id: savedDevice.id,
        });
      }
    },
  );

  test("should return 200 for HealthCheck", async () => {
    const res = await callRpc<{}, {}>("HealthCheck", {});
    expect(res.status).toBe(200);
  });
});
