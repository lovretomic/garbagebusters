import { prisma } from "../lib/prisma";
import { AppError } from "../error-handling/app.error";
import {
  getAssociationRegionWithClient,
  normalizeOptionalRegion,
  resolveReportRegion,
} from "../reports/reports.service";

export async function getActions() {
  const actions = await prisma.cleanup_Action.findMany({
    include: {
      _count: {
        select: {
          volunteers: true,
        },
      },
    },
  });

  return actions.map((action) => ({
    ...action,
    id: action.ID_Action,
  }));
}

export async function getActionsByUserId(id: number) {
  const actions = await prisma.cleanup_Action.findMany({
    where: {
      organizer: {
        ID_User: id,
      },
    },
    include: {
      _count: {
        select: {
          volunteers: true,
        },
      },
    },
  });

  return actions.map((action) => ({
    ...action,
  }));
}

export async function getActionById(id: number) {
  const action = await prisma.cleanup_Action.findUnique({
    where: {
      ID_Action: id,
    },
    include: {
      _count: {
        select: {
          volunteers: true,
        },
      },
    },
  });

  if (!action) {
    throw new AppError("Action not found.", 404);
  }

  return action;
}

export async function createActionWithClient(
  data: {
    name: string;
    description: string;
    max_volunteers: number;
    action_date: Date;
    action_time: string;
    action_location: string;
  },
  reportId: number,
  organizer: number,
  client: typeof prisma = prisma,
) {
  const associationRegion = await getAssociationRegionWithClient(organizer, client);

  if (!associationRegion) {
    throw new AppError("Approved eco-association required.", 403);
  }

  const report = await client.report.findUnique({
    where: { ID_Report: reportId },
    select: {
      report_status: true,
      GPS_coordinates: true,
    },
  });

  if (!report) {
    throw new AppError("Report not found.", 404);
  }

  if (report.report_status !== "Prijavljeno") {
    throw new AppError("Report is not eligible for action creation.", 409);
  }

  const reportRegion = await resolveReportRegion(report);

  if (!reportRegion || reportRegion !== normalizeOptionalRegion(associationRegion)) {
    throw new AppError("Report is outside the association region.", 403);
  }

  return client.$transaction(async (tx) => {
    const transactionReport = await tx.report.findUnique({
      where: {
        ID_Report: reportId,
      },
      select: {
        report_status: true,
        GPS_coordinates: true,
      },
    });

    if (!transactionReport) {
      throw new AppError("Report not found.", 404);
    }

    if (
      transactionReport.report_status !== "Prijavljeno" ||
      transactionReport.GPS_coordinates !== report.GPS_coordinates
    ) {
      throw new AppError("Report is not eligible for action creation.", 409);
    }

    const updatedReports = await tx.report.updateMany({
      where: {
        ID_Report: reportId,
        report_status: "Prijavljeno",
        GPS_coordinates: report.GPS_coordinates,
      },
      data: {
        report_status: "Akcija u tijeku",
      },
    });

    if (updatedReports.count !== 1) {
      throw new AppError("Report is not eligible for action creation.", 409);
    }

    const action = await tx.cleanup_Action.create({
      data: {
        name: data.name,
        description: data.description,
        max_volunteers: data.max_volunteers,
        action_date: data.action_date,
        action_time: data.action_time,
        action_location: data.action_location,
        reports: {
          connect: {
            ID_Report: reportId,
          },
        },
        organizer: {
          connect: {
            ID_User: organizer,
          },
        },
      },
    });
    return action;
  });
}

export async function createAction(
  data: {
    name: string;
    description: string;
    max_volunteers: number;
    action_date: Date;
    action_time: string;
    action_location: string;
  },
  reportId: number,
  organizer: number,
) {
  return createActionWithClient(data, reportId, organizer);
}

export async function deleteAction(id: number, organizerId: number) {
  return prisma.cleanup_Action.deleteMany({
    where: {
      ID_Action: id,
      ID_User: organizerId,
    },
  });
}

export async function getVolunteersForAction(actionId: number) {
  const action = await prisma.cleanup_Action.findUnique({
    where: { ID_Action: actionId },
    include: {
      volunteers: {
        include: {
          citizen: {
            include: {
              user: {
                select: {
                  ID_User: true,
                  name: true,
                  surname: true,
                  username: true,
                  profile_photo: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!action) {
    throw new AppError("Action not found.", 404);
  }

  return action.volunteers.map((registration) => ({
    ID_User: registration.ID_User,
    ID_Action: registration.ID_Action,
    signup_time: registration.signup_time,
    citizen: registration.citizen.user,
  }));
}

export async function getActionCapacity(actionId: number) {
  const action = await prisma.cleanup_Action.findUnique({
    where: { ID_Action: actionId },
    include: {
      _count: {
        select: {
          volunteers: true,
        },
      },
    },
  });

  if (!action) {
    throw new AppError("Action not found.", 404);
  }

  const currentVolunteers = action._count.volunteers;

  return {
    ID_Action: action.ID_Action,
    max_volunteers: action.max_volunteers,
    current_volunteers: currentVolunteers,
    available_spots: Math.max(0, action.max_volunteers - currentVolunteers),
    is_full: currentVolunteers >= action.max_volunteers,
  };
}

export async function getAllActionsCapacity() {
  const actions = await prisma.cleanup_Action.findMany({
    include: {
      _count: {
        select: {
          volunteers: true,
        },
      },
    },
  });

  return actions.map((action) => ({
    ID_Action: action.ID_Action,
    max_volunteers: action.max_volunteers,
    current_volunteers: action._count.volunteers,
    available_spots: Math.max(0, action.max_volunteers - action._count.volunteers),
    is_full: action._count.volunteers >= action.max_volunteers,
  }));
}
