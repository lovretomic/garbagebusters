import { prisma } from "../lib/prisma";
import { AppError } from "../error-handling/app.error";

async function checkWarden(userID: number) {
  const warden = await prisma.warden.findUnique({
    where: {
      ID_User: userID,
    },
  });

  if (!warden) {
    throw new AppError("Warden access required.", 403);
  }
}

export async function getClosureRequests(userID: number) {
  await checkWarden(userID);

  return prisma.report.findMany({
    where: {
      OR: [{ ID_Warden: userID }, { ID_Warden: null }],
      report_status: "Akcija u tijeku",
      photos_after: {
        not: "",
      },
    },
    select: {
      ID_Report: true,
      category: true,
      GPS_coordinates: true,
      photos_before: true,
      photos_after: true,
      waste_volume: true,
      Report_date: true,
      citizen: {
        select: {
          user: {
            select: {
              ID_User: true,
              name: true,
              surname: true,
            },
          },
        },
      },
      cleanup_action: {
        select: {
          ID_Action: true,
          name: true,
          action_date: true,
          action_location: true,
        },
      },
    },
  });
}

export async function approveClosureRequest(userID: number, reportID: number) {
  await checkWarden(userID);

  const report = await prisma.report.findFirst({
    where: {
      ID_Report: reportID,
      OR: [{ ID_Warden: userID }, { ID_Warden: null }],
      report_status: "Akcija u tijeku",
      photos_after: {
        not: "",
      },
    },
  });

  if (!report) {
    throw new AppError("Closure request not found.", 404);
  }

  return prisma.report.update({
    where: {
      ID_Report: reportID,
    },
    data: {
      report_status: "Očišćeno",
      ID_Warden: userID,
    },
  });
}

export async function rejectClosureRequest(userID: number, reportID: number) {
  await checkWarden(userID);

  const report = await prisma.report.findFirst({
    where: {
      ID_Report: reportID,
      OR: [{ ID_Warden: userID }, { ID_Warden: null }],
      report_status: "Akcija u tijeku",
      photos_after: {
        not: "",
      },
    },
  });

  if (!report) {
    throw new AppError("Closure request not found.", 404);
  }

  return prisma.report.update({
    where: {
      ID_Report: reportID,
    },
    data: {
      report_status: "Akcija u tijeku",
      photos_after: "",
      ID_Warden: userID,
    },
  });
}
