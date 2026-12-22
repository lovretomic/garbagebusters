import test from "node:test";
import assert from "node:assert/strict";
import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { AppError } from "../error-handling/app.error";
import { requireAuth, requireCitizen } from "../auth/auth.middleware";
import { requireAdmin } from "../auth/admin.middleware";
import { rejectReportWithClient, getVisibleReportsWithClient } from "./reports.service";
import {
  rejectReportControllerWithService,
  getVisibleReportsControllerWithService,
} from "./reports.controller";
import listReportsRoutes from "./list-reports.routes";
import reportsRoutes from "./reports.routes";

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
