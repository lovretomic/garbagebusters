/* eslint-disable @typescript-eslint/no-explicit-any */
import test from "node:test";
import assert from "node:assert/strict";
import { Request, Response } from "express";
import { prisma } from "../src/lib/prisma";
import { requireApprovedAssociation } from "../src/auth/association.middleware";
import { requireAdmin } from "../src/auth/admin.middleware";
import {
  approveAssociationWithClient,
  getPendingAssociationsWithClient,
  rejectAssociationWithClient,
} from "../src/associations/associations.service";
import { parseAssociationId } from "../src/associations/associations.controller";
import { AppError } from "../src/error-handling/app.error";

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

test("association IDs must be positive decimal Prisma Int values", () => {
  for (const id of ["", "0", "-1", "3.5", "1e2", "0x10", " 12", "2147483648"]) {
    assert.equal(parseAssociationId(id), null);
  }

  assert.equal(parseAssociationId("12"), 12);
  assert.equal(parseAssociationId("2147483647"), 2147483647);
});

test("association admin authorization", async () => {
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

test("only explicitly approved associations pass protected association operations", async () => {
  for (const [isApproved, status] of [
    [null, 403],
    [false, 403],
    [true, 200],
  ] as const) {
    const response = responseMock();
    let called = false;
    await requireApprovedAssociation(
      { session: { user: { id: 7 } } } as unknown as Request,
      response as unknown as Response,
      () => {
        called = true;
      },
      {
        eco_Association: {
          findUnique: async () => ({ is_approved: isApproved }),
        },
      } as unknown as typeof prisma,
    );
    assert.equal(response.statusCode, status);
    assert.equal(called, isApproved === true);
  }
});

test("pending listing only returns null approval associations", async () => {
  const client = {
    eco_Association: {
      findMany: async (args: any) => {
        assert.deepEqual(args.where, { is_approved: null });
        assert.deepEqual(args.select.OIB, true);
        assert.deepEqual(args.select.region, true);
        return [
          {
            ID_User: 12,
            is_approved: null,
            OIB: "12345678901",
            region: "Zagreb",
            user: { name: "Eco", email: "eco@example.test" },
          },
        ];
      },
    },
  } as unknown as typeof prisma;

  assert.deepEqual(await getPendingAssociationsWithClient(client), [
    {
      id: 12,
      name: "Eco",
      email: "eco@example.test",
      OIB: "12345678901",
      region: "Zagreb",
      is_approved: null,
    },
  ]);
});

function mutableAssociationClient(initialApproval: boolean | null) {
  let isApproved = initialApproval;
  let attempts = 0;
  const client = {
    eco_Association: {
      findUnique: async () => ({
        ID_User: 12,
        is_approved: isApproved,
        OIB: "12345678901",
        region: "Zagreb",
        user: { name: "Eco", email: "eco@example.test" },
      }),
      updateMany: async (args: any) => {
        assert.deepEqual(args.where, { ID_User: 12, is_approved: null });
        attempts++;
        if (isApproved !== null) return { count: 0 };
        isApproved = args.data.is_approved;
        return { count: 1 };
      },
    },
  } as unknown as typeof prisma;

  return {
    client,
    approval: () => isApproved,
    attempts: () => attempts,
  };
}

test("pending association can be approved atomically", async () => {
  const fake = mutableAssociationClient(null);
  const result = await approveAssociationWithClient(12, fake.client);
  assert.equal(fake.approval(), true);
  assert.equal(result.is_approved, true);
  assert.equal(result.id, 12);
});

test("pending association can be rejected atomically", async () => {
  const fake = mutableAssociationClient(null);
  const result = await rejectAssociationWithClient(12, fake.client);
  assert.equal(fake.approval(), false);
  assert.equal(result.is_approved, false);
});

test("missing and repeated decisions return 404/409", async () => {
  const missing = {
    eco_Association: {
      findUnique: async () => null,
    },
  } as unknown as typeof prisma;
  await assert.rejects(
    () => approveAssociationWithClient(404, missing),
    (error: unknown) => error instanceof AppError && error.statusCode === 404,
  );

  const approved = mutableAssociationClient(true);
  await assert.rejects(
    () => approveAssociationWithClient(12, approved.client),
    (error: unknown) => error instanceof AppError && error.statusCode === 409,
  );

  const rejected = mutableAssociationClient(false);
  await assert.rejects(
    () => approveAssociationWithClient(12, rejected.client),
    (error: unknown) => error instanceof AppError && error.statusCode === 409,
  );
  assert.equal(rejected.attempts(), 0);
});

test("competing decisions make two conditional updates but only one succeeds", async () => {
  const fake = mutableAssociationClient(null);
  const results = await Promise.allSettled([
    approveAssociationWithClient(12, fake.client),
    rejectAssociationWithClient(12, fake.client),
  ]);

  assert.equal(fake.attempts(), 2);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  for (const result of results) {
    if (result.status === "rejected") {
      assert.ok(result.reason instanceof AppError);
      assert.equal(result.reason.statusCode, 409);
    } else {
      assert.equal(result.value.is_approved, fake.approval());
    }
  }
});
