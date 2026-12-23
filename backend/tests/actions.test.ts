import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/prisma";
import { AppError } from "../src/error-handling/app.error";
import { createActionWithClient } from "../src/actions/actions.service";

const data = {
  name: "Cleanup",
  description: "Cleanup action",
  max_volunteers: 10,
  action_date: new Date("2027-01-01"),
  action_time: "10:00",
  action_location: "Zagreb",
};

function transactionClient(status: string, statusChanges = { count: 1 }) {
  let cleanupCreates = 0;
  const tx = {
    report: {
      findUnique: async () => ({ report_status: status }),
      updateMany: async (args: { where: unknown; data: unknown }) => {
        assert.deepEqual(args.where, { ID_Report: 12, report_status: "Prijavljeno" });
        assert.deepEqual(args.data, { report_status: "Akcija u tijeku" });
        return statusChanges;
      },
    },
    cleanup_Action: {
      create: async () => {
        cleanupCreates++;
        return { ID_Action: 1 };
      },
    },
  };

  return {
    tx,
    client: {
      $transaction: async (callback: (transaction: typeof tx) => unknown) => callback(tx),
    } as unknown as typeof prisma,
    cleanupCreateCount: () => cleanupCreates,
  };
}

test("rejected reports cannot be assigned to cleanup actions", async () => {
  const fake = transactionClient("Odbačeno");
  await assert.rejects(
    () => createActionWithClient(data, 12, 5, fake.client),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 409 &&
      error.message.includes("not eligible"),
  );
  assert.equal(fake.cleanupCreateCount(), 0);
});

test("missing reports cannot create actions", async () => {
  const tx = {
    report: { findUnique: async () => null },
  };
  const client = {
    $transaction: async (callback: (transaction: typeof tx) => unknown) => callback(tx),
  } as unknown as typeof prisma;

  await assert.rejects(
    () => createActionWithClient(data, 12, 5, client),
    (error: unknown) => error instanceof AppError && error.statusCode === 404,
  );
});

test("eligible reports can create actions", async () => {
  const fake = transactionClient("Prijavljeno");
  const action = await createActionWithClient(data, 12, 5, fake.client);
  assert.deepEqual(action, { ID_Action: 1 });
  assert.equal(fake.cleanupCreateCount(), 1);
});

test("a lost conditional update returns 409 and skips action creation", async () => {
  const fake = transactionClient("Prijavljeno", { count: 0 });
  await assert.rejects(
    () => createActionWithClient(data, 12, 5, fake.client),
    (error: unknown) => error instanceof AppError && error.statusCode === 409,
  );
  assert.equal(fake.cleanupCreateCount(), 0);
});
