/* eslint-disable @typescript-eslint/no-explicit-any */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import { prisma } from "../lib/prisma";
import { cloudinary } from "../lib/cloudinary";
import reportsRoutes from "./reports.routes";
import { createReportController } from "./reports.controller";

const originalCitizenFindUnique = (prisma.citizen as any).findUnique;
const originalReportCreate = (prisma.report as any).create;
const originalReportUpdateMany = (prisma.report as any).updateMany;
const originalReportFindUnique = (prisma.report as any).findUnique;
const originalReportFindMany = (prisma.report as any).findMany;
const originalUploadStream = (cloudinary.uploader as any).upload_stream;
const originalDestroy = (cloudinary.uploader as any).destroy;

let server: ReturnType<ReturnType<typeof express>["listen"]>;
let baseUrl: string;

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

function sessionMiddleware(
  req: express.Request,
  _res: express.Response,
  next: express.NextFunction,
) {
  const userId = req.header("x-test-user");

  (req as any).session = userId
    ? { user: { id: Number(userId), email: "test@example.com", name: "Test" } }
    : {};
  next();
}

function app() {
  const application = express();
  application.use(express.json());
  application.use(sessionMiddleware);
  application.use("/reports", reportsRoutes);
  return application;
}

function mockSuccessfulUpload() {
  (cloudinary.uploader as any).upload_stream = (_options: any, callback: any) => ({
    end: (buffer: Buffer) => {
      if (!buffer.length) {
        callback(new Error("empty"));
        return;
      }
      callback(null, {
        secure_url: "https://res.cloudinary.test/report-photo.jpg",
        public_id: "ecosentry/report-photos/test-public-id",
      });
    },
  });
}

before(async () => {
  (prisma.citizen as any).findUnique = async ({ where }: any) =>
    where.ID_User === 999 ? null : { ID_User: where.ID_User };
  (prisma.report as any).create = async ({ data }: any) => ({
    ID_Report: 42,
    photos_after: "",
    report_status: "Prijavljeno",
    ...data,
  });
  (prisma.report as any).updateMany = async () => ({ count: 1 });
  (prisma.report as any).findUnique = async () => ({
    ID_Report: 1,
    GPS_coordinates: "45.8,15.9",
    category: "mixed",
    waste_volume: 1,
    photos_before: "https://example.test/photo.jpg",
    photos_after: "",
    report_status: "Prijavljeno",
  });
  (prisma.report as any).findMany = async () => [
    { ID_Report: 1, GPS_coordinates: "45.8,15.9", report_status: "Prijavljeno" },
  ];

  mockSuccessfulUpload();
  (cloudinary.uploader as any).destroy = async () => ({ result: "ok" });

  await new Promise<void>((resolve) => {
    server = app().listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    });
  });
});

after(async () => {
  (prisma.citizen as any).findUnique = originalCitizenFindUnique;
  (prisma.report as any).create = originalReportCreate;
  (prisma.report as any).updateMany = originalReportUpdateMany;
  (prisma.report as any).findUnique = originalReportFindUnique;
  (prisma.report as any).findMany = originalReportFindMany;
  (cloudinary.uploader as any).upload_stream = originalUploadStream;
  (cloudinary.uploader as any).destroy = originalDestroy;
  await new Promise<void>((resolve) => server?.close(() => resolve()));
});

function form(
  fields: Record<string, string>,
  photos: Array<{ name?: string; bytes?: Buffer; type?: string }> = [
    { bytes: png, type: "image/png" },
  ],
) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    data.append(key, value);
  }
  for (const photo of photos) {
    data.append(
      "photo",
      new Blob([Uint8Array.from(photo.bytes ?? Buffer.alloc(0))], {
        type: photo.type ?? "image/png",
      }),
      photo.name ?? "photo.png",
    );
  }
  return data;
}

async function post(
  fields: Record<string, string>,
  photos?: Array<{ name?: string; bytes?: Buffer; type?: string }>,
  userId = "7",
) {
  return fetch(`${baseUrl}/reports/`, {
    method: "POST",
    headers: userId ? { "x-test-user": userId } : {},
    body: form(fields, photos),
  });
}

const validFields = {
  GPS_coordinates: "45.8,15.9",
  category: "mixed",
  waste_volume: "1.5",
};

test("POST report requires authentication and Citizen before upload", async () => {
  let uploadCalls = 0;
  (cloudinary.uploader as any).upload_stream = () => {
    uploadCalls++;
    throw new Error("should not upload");
  };

  const unauthenticated = await fetch(`${baseUrl}/reports/`, {
    method: "POST",
    body: form(validFields),
  });
  assert.equal(unauthenticated.status, 401);

  const notCitizen = await post(validFields, undefined, "999");
  assert.equal(notCitizen.status, 403);
  assert.equal(uploadCalls, 0);
});

test("POST report validates local multipart input before upload", async (t) => {
  let uploadCalls = 0;
  let createCalls = 0;
  (cloudinary.uploader as any).upload_stream = (_options: any, callback: any) => {
    uploadCalls++;
    callback(null, {
      secure_url: "https://res.cloudinary.test/report-photo.jpg",
      public_id: "test-public-id",
    });
    return { end() {} };
  };
  (prisma.report as any).create = async (args: any) => {
    createCalls++;
    return { ID_Report: 42, photos_after: "", report_status: "Prijavljeno", ...args.data };
  };

  await t.test("missing photo", async () => {
    const data = new FormData();
    for (const [key, value] of Object.entries(validFields)) data.append(key, value);
    const response = await fetch(`${baseUrl}/reports/`, {
      method: "POST",
      headers: { "x-test-user": "7" },
      body: data,
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).message, /Photo is required/);
  });

  await t.test("fake JPEG", async () => {
    const response = await post(validFields, [
      { bytes: Buffer.from("not jpeg"), type: "image/jpeg" },
    ]);
    assert.equal(response.status, 415);
  });

  await t.test("unsupported type", async () => {
    const response = await post(validFields, [{ bytes: Buffer.from("text"), type: "text/plain" }]);
    assert.equal(response.status, 415);
  });

  await t.test("empty file", async () => {
    const response = await post(validFields, [{ bytes: Buffer.alloc(0), type: "image/png" }]);
    assert.equal(response.status, 400);
  });

  await t.test("oversize file", async () => {
    const response = await post(validFields, [
      { bytes: Buffer.alloc(5 * 1024 * 1024 + 1), type: "image/png" },
    ]);
    assert.equal(response.status, 413);
  });

  await t.test("old JSON URL request", async () => {
    const response = await fetch(`${baseUrl}/reports/`, {
      method: "POST",
      headers: { "x-test-user": "7", "content-type": "application/json" },
      body: JSON.stringify({ ...validFields, photos_before: "https://example.test/photo.jpg" }),
    });
    assert.equal(response.status, 415);
  });

  for (const [name, fields] of [
    ["missing category", { GPS_coordinates: "45.8,15.9", waste_volume: "1.5" }],
    ["GPS missing longitude", { GPS_coordinates: "45.8,", category: "mixed", waste_volume: "1.5" }],
    [
      "GPS extra coordinate",
      { GPS_coordinates: "45.8,15.9,1", category: "mixed", waste_volume: "1.5" },
    ],
    ["GPS latitude range", { GPS_coordinates: "91,15.9", category: "mixed", waste_volume: "1.5" }],
    [
      "GPS longitude range",
      { GPS_coordinates: "45.8,181", category: "mixed", waste_volume: "1.5" },
    ],
    ["invalid volume", { GPS_coordinates: "45.8,15.9", category: "mixed", waste_volume: "1abc" }],
    ["missing volume", { GPS_coordinates: "45.8,15.9", category: "mixed" }],
  ] as Array<[string, Record<string, string>]>) {
    await t.test(name, async () => {
      const response = await post(fields);
      assert.equal(response.status, 400);
    });
  }

  await t.test("wrong field and duplicate photos", async () => {
    const wrongField = new FormData();
    for (const [key, value] of Object.entries(validFields)) wrongField.append(key, value);
    wrongField.append("image", new Blob([png], { type: "image/png" }), "photo.png");
    const wrongResponse = await fetch(`${baseUrl}/reports/`, {
      method: "POST",
      headers: { "x-test-user": "7" },
      body: wrongField,
    });
    assert.equal(wrongResponse.status, 400);

    const duplicate = new FormData();
    for (const [key, value] of Object.entries(validFields)) duplicate.append(key, value);
    duplicate.append("photo", new Blob([png], { type: "image/png" }), "one.png");
    duplicate.append("photo", new Blob([png], { type: "image/png" }), "two.png");
    const duplicateResponse = await fetch(`${baseUrl}/reports/`, {
      method: "POST",
      headers: { "x-test-user": "7" },
      body: duplicate,
    });
    assert.equal(duplicateResponse.status, 400);
  });

  assert.equal(uploadCalls, 0);
  assert.equal(createCalls, 0);
});

test("POST report accepts 0,0 and converts textual volume", async () => {
  mockSuccessfulUpload();
  let createArgs: any;
  (prisma.report as any).create = async (args: any) => {
    createArgs = args;
    return { ID_Report: 42, photos_after: "", report_status: "Prijavljeno", ...args.data };
  };

  const response = await post({
    GPS_coordinates: "0,0",
    category: "mixed",
    waste_volume: "1.5",
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(createArgs.data.citizen.connect.ID_User, 7);
  assert.equal(createArgs.data.report_status, "Prijavljeno");
  assert.equal(createArgs.data.photos_before, "https://res.cloudinary.test/report-photo.jpg");
  assert.equal(createArgs.data.photos_after, "");
  assert.equal(createArgs.data.waste_volume, 1.5);
  assert.equal(body.report_status, "Prijavljeno");
});

test("Cloudinary and database failure behavior", async (t) => {
  await t.test("Cloudinary failure does not create report", async () => {
    let createCalls = 0;
    (prisma.report as any).create = async (args: any) => {
      createCalls++;
      return args.data;
    };
    (cloudinary.uploader as any).upload_stream = (_options: any, callback: any) => ({
      end: () => callback(new Error("provider secret")),
    });
    const response = await post(validFields);
    assert.equal(response.status, 502);
    assert.equal(createCalls, 0);
  });

  await t.test("database failure cleans only new public id", async () => {
    (cloudinary.uploader as any).upload_stream = (_options: any, callback: any) => ({
      end: () =>
        callback(null, {
          secure_url: "https://res.cloudinary.test/new.jpg",
          public_id: "ecosentry/report-photos/new",
        }),
    });
    const destroyed: string[] = [];
    (cloudinary.uploader as any).destroy = async (publicId: string) => {
      destroyed.push(publicId);
    };
    (prisma.report as any).create = async () => {
      throw new Error("database secret");
    };
    const response = await post(validFields);
    assert.equal(response.status, 500);
    assert.deepEqual(destroyed, ["ecosentry/report-photos/new"]);
  });

  await t.test("cleanup failure preserves database error", async () => {
    mockSuccessfulUpload();
    (cloudinary.uploader as any).destroy = async () => {
      throw new Error("cleanup secret");
    };
    (prisma.report as any).create = async () => {
      throw new Error("database secret");
    };
    const response = await post(validFields);
    assert.equal(response.status, 500);
    assert.doesNotMatch(
      JSON.stringify(await response.json()),
      /database secret|cleanup secret|provider/,
    );
  });

  await t.test("invalid upload URL cleans the new image without a database write", async () => {
    const destroyed: string[] = [];
    let createCalls = 0;
    (cloudinary.uploader as any).upload_stream = (_options: any, callback: any) => ({
      end: () => callback(null, { secure_url: "http://example.test/a.jpg", public_id: "bad-url" }),
    });
    (cloudinary.uploader as any).destroy = async (id: string) => {
      destroyed.push(id);
    };
    (prisma.report as any).create = async () => {
      createCalls++;
    };

    const response = await post(validFields);
    assert.equal(response.status, 502);
    assert.equal(createCalls, 0);
    assert.deepEqual(destroyed, ["bad-url"]);
  });

  await t.test("response failure after a successful insert keeps the image", async () => {
    mockSuccessfulUpload();
    let createCalls = 0;
    let destroyCalls = 0;
    (prisma.report as any).create = async () => {
      createCalls++;
      return { ID_Report: 42 };
    };
    (cloudinary.uploader as any).destroy = async () => {
      destroyCalls++;
    };

    const req = {
      session: { user: { id: 7 } },
      is: () => true,
      body: validFields,
      file: { buffer: png },
    } as unknown as express.Request;
    const codes: number[] = [];
    const res = {
      status(code: number) {
        codes.push(code);
        return this;
      },
      json() {
        throw new Error("Response serialization failed");
      },
    } as unknown as express.Response;

    await assert.rejects(createReportController(req, res), /Response serialization failed/);
    assert.equal(createCalls, 1);
    assert.equal(destroyCalls, 0);
    assert.deepEqual(codes, [201]);
  });

  await t.test("successful write does not destroy", async () => {
    let destroyCalls = 0;
    (cloudinary.uploader as any).destroy = async () => {
      destroyCalls++;
    };
    mockSuccessfulUpload();
    (prisma.report as any).create = async (args: any) => ({
      ID_Report: 42,
      report_status: "Prijavljeno",
      photos_after: "",
      ...args.data,
    });
    const response = await post(validFields);
    assert.equal(response.status, 201);
    assert.equal(destroyCalls, 0);
  });
});

test("PATCH photo URL and allowed PATCH/visible privacy", async () => {
  const patchPhoto = await fetch(`${baseUrl}/reports/1`, {
    method: "PATCH",
    headers: { "x-test-user": "7", "content-type": "application/json" },
    body: JSON.stringify({ photos_before: "https://example.test/submitted.jpg" }),
  });
  assert.equal(patchPhoto.status, 400);

  const longCategory = await fetch(`${baseUrl}/reports/1`, {
    method: "PATCH",
    headers: { "x-test-user": "7", "content-type": "application/json" },
    body: JSON.stringify({ category: "a".repeat(101) }),
  });
  assert.equal(longCategory.status, 400);
  assert.equal((await longCategory.json()).field, "category");

  const patchOther = await fetch(`${baseUrl}/reports/1`, {
    method: "PATCH",
    headers: { "x-test-user": "7", "content-type": "application/json" },
    body: JSON.stringify({ GPS_coordinates: "0,0", category: "mixed" }),
  });
  assert.equal(patchOther.status, 200);

  const visible = await fetch(`${baseUrl}/reports/visible`, {
    headers: { "x-test-user": "7" },
  });
  assert.equal(visible.status, 200);
  const visibleBody = await visible.json();
  assert.equal(JSON.stringify(visibleBody).includes("photos_before"), false);
});
