/* eslint-disable @typescript-eslint/no-explicit-any */
import test from "node:test";
import assert from "node:assert/strict";
import { Request, Response } from "express";
import { prisma } from "../src/lib/prisma";
import { AppError } from "../src/error-handling/app.error";
import { requireAuth, requireCitizen } from "../src/auth/auth.middleware";
import { requireAdmin } from "../src/auth/admin.middleware";
import {
  getActiveReportForAssociation,
  getActiveReportsForAssociation,
  rejectReportWithClient,
  getVisibleReportsWithClient,
} from "../src/reports/reports.service";
import {
  rejectReportControllerWithService,
  getVisibleReportsControllerWithService,
} from "../src/reports/reports.controller";
import {
  clearGeocodingCache,
  getRegionFromCoordinates,
  normalizeRegion,
} from "../src/lib/geocoding";
import listReportsRoutes from "../src/reports/list-reports.routes";
import reportsRoutes from "../src/reports/reports.routes";

function responseMock() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
}

test("unauthenticated and non-admin rejection access is denied", async () => {
  const unauthenticated = responseMock();
  await requireAdmin({ session: {} } as Request, unauthenticated as unknown as Response, () =>
    assert.fail("next should not be called"),
  );
  assert.equal(unauthenticated.statusCode, 401);

  const forbidden = responseMock();
  await requireAdmin(
    { session: { user: { id: 2 } } } as unknown as Request,
    forbidden as unknown as Response,
    () => assert.fail("next should not be called"),
    {
      admin: { findUnique: async () => null },
    } as unknown as typeof prisma,
  );
  assert.equal(forbidden.statusCode, 403);
});

test("reject controller validates ID and missing/already rejected reports", async () => {
  const invalid = responseMock();
  await rejectReportControllerWithService(
    { params: { id: "abc" } } as unknown as Request,
    invalid as unknown as Response,
    (async () => null) as never,
  );
  assert.equal(invalid.statusCode, 400);

  const missing = responseMock();
  await rejectReportControllerWithService(
    { params: { id: "12" } } as unknown as Request,
    missing as unknown as Response,
    (async () => null) as never,
  );
  assert.equal(missing.statusCode, 404);

  const appErrorResponse = responseMock();
  await rejectReportControllerWithService(
    { params: { id: "12" } } as unknown as Request,
    appErrorResponse as unknown as Response,
    async () => {
      throw new AppError("Report not found or cannot be rejected.", 404);
    },
  );
  assert.equal(appErrorResponse.statusCode, 404);
});

test("successful rejection remains stored and returns React Admin id", async () => {
  let status = "Prijavljeno";
  const client = {
    report: {
      updateMany: async (args: { where: unknown; data: unknown }) => {
        assert.deepEqual(args.where, { ID_Report: 12, report_status: "Prijavljeno" });
        assert.deepEqual(args.data, { report_status: "Odbačeno" });
        if (status === "Odbačeno") return { count: 0 };
        status = "Odbačeno";
        return { count: 1 };
      },
      findUnique: async () => ({
        ID_Report: 12,
        report_status: status,
        GPS_coordinates: "45,16",
      }),
    },
  } as unknown as typeof prisma;

  const stored = await rejectReportWithClient(12, client);
  assert.equal(status, "Odbačeno");
  assert.equal(stored?.report_status, "Odbačeno");
  await assert.rejects(
    () => rejectReportWithClient(12, client),
    (error: unknown) => error instanceof AppError && error.statusCode === 404,
  );

  const success = responseMock();
  await rejectReportControllerWithService(
    { params: { id: "12" } } as unknown as Request,
    success as unknown as Response,
    async () =>
      ({
        ID_Report: 12,
        GPS_coordinates: "45,16",
        photos_before: "",
        photos_after: "",
        category: "Other",
        waste_volume: 1,
        report_status: "Odbačeno",
        Report_date: new Date(),
        ID_Action: null,
        ID_User: 1,
        ID_Warden: null,
      }) as never,
  );
  assert.equal(success.statusCode, 200);
  assert.equal((success.body as { id: number }).id, 12);
});

test("visible reports require a citizen and expose only map fields", async () => {
  const unauthenticated = responseMock();
  requireAuth({ session: {} } as Request, unauthenticated as unknown as Response, () =>
    assert.fail("next should not be called"),
  );
  assert.equal(unauthenticated.statusCode, 401);

  const unauthorized = responseMock();
  await requireCitizen(
    { session: { user: { id: 2 } } } as unknown as Request,
    unauthorized as unknown as Response,
    () => assert.fail("next should not be called"),
    {
      citizen: { findUnique: async () => null },
    } as unknown as typeof prisma,
  );
  assert.equal(unauthorized.statusCode, 403);

  const client = {
    report: {
      findMany: async (args: { where: unknown; select: unknown }) => {
        assert.deepEqual(args.where, { report_status: { not: "Odbačeno" } });
        assert.deepEqual(args.select, {
          ID_Report: true,
          GPS_coordinates: true,
          report_status: true,
        });
        return [{ ID_Report: 1, GPS_coordinates: "45,16", report_status: "Prijavljeno" }];
      },
    },
  } as unknown as typeof prisma;
  const reports = await getVisibleReportsWithClient(client);
  assert.deepEqual(reports, [
    { ID_Report: 1, GPS_coordinates: "45,16", report_status: "Prijavljeno" },
  ]);

  const response = responseMock();
  await getVisibleReportsControllerWithService(
    {} as Request,
    response as unknown as Response,
    async () => reports,
  );
  assert.deepEqual(Object.keys((response.body as object[])[0]).sort(), [
    "GPS_coordinates",
    "ID_Report",
    "report_status",
  ]);
});

test("administrator report listing route remains mounted", () => {
  assert.ok(reportsRoutes.stack.some((layer) => layer.handle === listReportsRoutes));
  const route = (listReportsRoutes.stack as Array<{ route?: { path: string } }>).find(
    (layer) => layer.route?.path === "/",
  );
  assert.ok(route);
});

test("association active report visibility uses status and normalized region", async () => {
  clearGeocodingCache();
  const originalAssociationFindUnique = (prisma.eco_Association as any).findUnique;
  const originalReportFindMany = (prisma.report as any).findMany;
  const originalReportFindUnique = (prisma.report as any).findUnique;
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.OPENWEATHER_API_KEY;

  process.env.OPENWEATHER_API_KEY = "test-key";
  (prisma.eco_Association as any).findUnique = async () => ({
    is_approved: true,
    region: "  ZAGREB ",
  });
  (prisma.report as any).findMany = async (args: any) => {
    assert.deepEqual(args.where, { report_status: "Prijavljeno" });
    return [
      {
        ID_Report: 1,
        GPS_coordinates: "45.815,15.982",
        report_status: "Prijavljeno",
        category: "mixed",
      },
      {
        ID_Report: 2,
        GPS_coordinates: "45.327,14.442",
        report_status: "Prijavljeno",
        category: "mixed",
      },
    ];
  };
  (prisma.report as any).findUnique = async ({ where }: any) => {
    if (where.ID_Report === 1) {
      return {
        ID_Report: 1,
        GPS_coordinates: "45.815,15.982",
        photos_before: "https://example.test/photo.jpg",
        category: "mixed",
        waste_volume: null,
        report_status: "Prijavljeno",
        Report_date: new Date("2026-01-01"),
      };
    }
    return null;
  };
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const latitude = url.searchParams.get("lat");

    return new Response(
      JSON.stringify([
        latitude === "45.815"
          ? { country: "HR", name: "Zagreb", local_names: { hr: "Zagreb" } }
          : { country: "HR", name: "Rijeka", local_names: { hr: "Rijeka" } },
      ]),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const reports = await getActiveReportsForAssociation(7);
    assert.deepEqual(
      reports?.map((report) => report.ID_Report),
      [1],
    );

    const report = await getActiveReportForAssociation(7, 1);
    assert.equal(report?.ID_Report, 1);

    (prisma.report as any).findUnique = async () => ({
      ID_Report: 2,
      GPS_coordinates: "45.327,14.442",
      photos_before: "https://example.test/rijeka.jpg",
      category: "mixed",
      waste_volume: null,
      report_status: "Prijavljeno",
      Report_date: new Date("2026-01-01"),
    });
    assert.equal(await getActiveReportForAssociation(7, 2), null);
  } finally {
    (prisma.eco_Association as any).findUnique = originalAssociationFindUnique;
    (prisma.report as any).findMany = originalReportFindMany;
    (prisma.report as any).findUnique = originalReportFindUnique;
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.OPENWEATHER_API_KEY;
    else process.env.OPENWEATHER_API_KEY = originalApiKey;
  }
});

test("region normalization handles Zagreb alias and distinct Croatian cities", () => {
  assert.equal(normalizeRegion("Zagreb"), normalizeRegion("Grad Zagreb"));
  assert.equal(normalizeRegion("  GRAD   Zagreb "), normalizeRegion("zagreb"));
  assert.equal(normalizeRegion("ＲＩＪＥＫＡ"), "rijeka");
  assert.equal(normalizeRegion("Rijeka"), "rijeka");
  assert.notEqual(normalizeRegion("Zagreb"), normalizeRegion("Rijeka"));
});

test("geocoding distinguishes invalid coordinates and missing API configuration", async () => {
  clearGeocodingCache();
  const originalApiKey = process.env.OPENWEATHER_API_KEY;
  delete process.env.OPENWEATHER_API_KEY;

  await assert.rejects(
    () => getRegionFromCoordinates("45.8,"),
    (error: unknown) => error instanceof AppError && error.statusCode === 400,
  );

  await assert.rejects(
    () => getRegionFromCoordinates("45.8,15.9"),
    (error: unknown) => error instanceof AppError && error.statusCode === 500,
  );

  if (originalApiKey === undefined) delete process.env.OPENWEATHER_API_KEY;
  else process.env.OPENWEATHER_API_KEY = originalApiKey;
});

test("geocoding handles empty results and external failures", async () => {
  clearGeocodingCache();
  const originalApiKey = process.env.OPENWEATHER_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.OPENWEATHER_API_KEY = "test-key";

  globalThis.fetch = (async () => new Response("[]", { status: 200 })) as typeof fetch;
  assert.equal(await getRegionFromCoordinates("45.8,15.9"), null);

  for (const status of [429, 500, 503]) {
    clearGeocodingCache();
    globalThis.fetch = (async () => new Response("", { status })) as typeof fetch;
    await assert.rejects(
      () => getRegionFromCoordinates("45.8,15.9"),
      (error: unknown) => error instanceof AppError && error.statusCode === 503,
    );
  }

  clearGeocodingCache();
  globalThis.fetch = (async () => {
    throw new Error("network down");
  }) as typeof fetch;
  await assert.rejects(
    () => getRegionFromCoordinates("45.8,15.9"),
    (error: unknown) => error instanceof AppError && error.statusCode === 503,
  );

  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.OPENWEATHER_API_KEY;
  else process.env.OPENWEATHER_API_KEY = originalApiKey;
});

test("geocoding timeout is reported as unavailable", { timeout: 7000 }, async () => {
  clearGeocodingCache();
  const originalApiKey = process.env.OPENWEATHER_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.OPENWEATHER_API_KEY = "test-key";

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    await new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () =>
        reject(new DOMException("Aborted", "AbortError")),
      );
    });
  }) as unknown as typeof fetch;

  await assert.rejects(
    () => getRegionFromCoordinates("45.8,15.9"),
    (error: unknown) => error instanceof AppError && error.statusCode === 503,
  );

  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.OPENWEATHER_API_KEY;
  else process.env.OPENWEATHER_API_KEY = originalApiKey;
});

test("geocoding caches hits and deduplicates concurrent lookups", async () => {
  clearGeocodingCache();
  const originalApiKey = process.env.OPENWEATHER_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.OPENWEATHER_API_KEY = "test-key";
  let calls = 0;

  globalThis.fetch = (async () => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 5));
    return new Response(
      JSON.stringify([{ country: "HR", name: "Zagreb", local_names: { hr: "Zagreb" } }]),
      { status: 200 },
    );
  }) as typeof fetch;

  const [first, second] = await Promise.all([
    getRegionFromCoordinates("45.8,15.9"),
    getRegionFromCoordinates("45.8,15.9"),
  ]);
  assert.equal(first, "Zagreb");
  assert.equal(second, "Zagreb");
  assert.equal(calls, 1);

  await getRegionFromCoordinates("45.8,15.9");
  assert.equal(calls, 1);

  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.OPENWEATHER_API_KEY;
  else process.env.OPENWEATHER_API_KEY = originalApiKey;
});

test("geocoding cache expires successful results", async () => {
  clearGeocodingCache();
  const originalApiKey = process.env.OPENWEATHER_API_KEY;
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  process.env.OPENWEATHER_API_KEY = "test-key";
  let calls = 0;

  let now = 1000;
  Date.now = () => now;
  globalThis.fetch = (async () => {
    calls++;
    return new Response(
      JSON.stringify([{ country: "HR", name: "Zagreb", local_names: { hr: "Zagreb" } }]),
      { status: 200 },
    );
  }) as typeof fetch;

  await getRegionFromCoordinates("45.8,15.9");
  await getRegionFromCoordinates("45.8,15.9");
  assert.equal(calls, 1);

  now += 10 * 60 * 1000 + 1;
  await getRegionFromCoordinates("45.8,15.9");
  assert.equal(calls, 2);

  Date.now = originalNow;
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.OPENWEATHER_API_KEY;
  else process.env.OPENWEATHER_API_KEY = originalApiKey;
});
