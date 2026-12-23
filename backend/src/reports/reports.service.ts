import { prisma } from "../lib/prisma";
import { AppError } from "../error-handling/app.error";
import { getRegionFromCoordinates, normalizeRegion } from "../lib/geocoding";

export async function getAssociationRegionWithClient(
  userId: number,
  client: Pick<typeof prisma, "eco_Association"> = prisma,
) {
  const association = await client.eco_Association.findUnique({
    where: { ID_User: userId },
    select: { is_approved: true, region: true },
  });

  if (!association || association.is_approved !== true) {
    return null;
  }

  return normalizeOptionalRegion(association.region);
}

export function normalizeOptionalRegion(region: string | null): string | null {
  if (!region) {
    return null;
  }

  const normalized = normalizeRegion(region);
  return normalized || null;
}

export async function resolveReportRegion(report: {
  GPS_coordinates: string;
}): Promise<string | null> {
  try {
    const region = await getRegionFromCoordinates(report.GPS_coordinates);
    return region ? normalizeRegion(region) : null;
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 400) {
      return null;
    }
    throw error;
  }
}

async function geocodeInBatches<T>(
  reports: T[],
  getCoordinates: (report: T) => string,
  limit = 4,
): Promise<Array<string | null>> {
  const regions: Array<string | null> = [];

  for (let index = 0; index < reports.length; index += limit) {
    const batch = reports.slice(index, index + limit);
    const batchRegions = await Promise.all(
      batch.map((report) => resolveReportRegion({ GPS_coordinates: getCoordinates(report) })),
    );
    regions.push(...batchRegions);
  }

  return regions;
}

export async function getActiveReportsForAssociation(userId: number) {
  const associationRegion = await getAssociationRegionWithClient(userId);

  if (!associationRegion) {
    return null;
  }

  const reports = await prisma.report.findMany({
    where: { report_status: "Prijavljeno" },
    select: {
      ID_Report: true,
      GPS_coordinates: true,
      report_status: true,
      category: true,
    },
    orderBy: [{ Report_date: "desc" }, { ID_Report: "desc" }],
  });

  const regions = await geocodeInBatches(reports, (report) => report.GPS_coordinates);

  return reports.filter((_report, index) => regions[index] === associationRegion);
}

export async function getActiveReportForAssociation(userId: number, reportId: number) {
  const associationRegion = await getAssociationRegionWithClient(userId);

  if (!associationRegion) {
    return null;
  }

  const report = await prisma.report.findUnique({
    where: { ID_Report: reportId },
    select: {
      ID_Report: true,
      GPS_coordinates: true,
      photos_before: true,
      category: true,
      waste_volume: true,
      report_status: true,
      Report_date: true,
    },
  });

  if (!report || report.report_status !== "Prijavljeno") {
    return null;
  }

  let reportRegion: string | null;

  try {
    const region = await getRegionFromCoordinates(report.GPS_coordinates);
    reportRegion = region ? normalizeRegion(region) : null;
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 400) {
      return null;
    }
    throw error;
  }

  if (!reportRegion || reportRegion !== associationRegion) {
    return null;
  }

  return report;
}

export async function getMyReports(userId: number) {
  return prisma.report.findMany({
    where: {
      ID_User: userId,
    },

    select: {
      ID_Report: true,
      category: true,
      report_status: true,
      Report_date: true,
      GPS_coordinates: true,
      photos_before: true,
    },

    orderBy: {
      Report_date: "desc",
    },
  });
}
export type CreateReportInput = {
  GPS_coordinates: string;
  photos_before: string;
  category: string;
  waste_volume: number | null;
};

export async function createReport(userId: number, data: CreateReportInput) {
  return prisma.report.create({
    data: {
      GPS_coordinates: data.GPS_coordinates,
      photos_before: data.photos_before,
      photos_after: "",
      category: data.category,
      waste_volume: data.waste_volume,
      report_status: "Prijavljeno",
      Report_date: new Date(),
      citizen: {
        connect: {
          ID_User: userId,
        },
      },
    },
  });
}

export type UpdateReportInput = Partial<Pick<CreateReportInput, "GPS_coordinates" | "category">> & {
  waste_volume?: number;
};

export async function updateReport(userId: number, reportId: number, data: UpdateReportInput) {
  const result = await prisma.report.updateMany({
    where: {
      ID_Report: reportId,
      ID_User: userId,
      report_status: "Prijavljeno",
      ID_Action: null,
      order: {
        none: {},
      },
    },
    data,
  });

  if (result.count === 0) {
    return null;
  }

  return prisma.report.findUnique({
    where: {
      ID_Report: reportId,
    },
  });
}

export async function deleteReport(userId: number, reportId: number): Promise<boolean> {
  const result = await prisma.report.deleteMany({
    where: {
      ID_Report: reportId,
      ID_User: userId,
      report_status: "Prijavljeno",
      ID_Action: null,
      order: {
        none: {},
      },
    },
  });

  return result.count === 1;
}

export async function getMyReportById(userId: number, reportId: number) {
  return prisma.report.findFirst({
    where: {
      ID_Report: reportId,
      ID_User: userId,
    },
    select: {
      ID_Report: true,
      GPS_coordinates: true,
      photos_before: true,
      photos_after: true,
      category: true,
      waste_volume: true,
      report_status: true,
      Report_date: true,
    },
  });
}

export async function rejectReportWithClient(
  reportId: number,
  client: Pick<typeof prisma, "report"> = prisma,
) {
  const result = await client.report.updateMany({
    where: {
      ID_Report: reportId,
      report_status: "Prijavljeno",
    },
    data: {
      report_status: "Odbačeno",
    },
  });

  if (result.count === 0) {
    throw new AppError("Report not found or cannot be rejected.", 404);
  }

  const report = await client.report.findUnique({
    where: {
      ID_Report: reportId,
    },
  });

  if (!report) {
    throw new AppError("Report not found or cannot be rejected.", 404);
  }

  return report;
}

export async function rejectReport(reportId: number) {
  return rejectReportWithClient(reportId);
}

export async function getVisibleReportsWithClient(client: Pick<typeof prisma, "report"> = prisma) {
  return client.report.findMany({
    where: {
      report_status: {
        not: "Odbačeno",
      },
    },
    select: {
      ID_Report: true,
      GPS_coordinates: true,
      report_status: true,
    },
  });
}

export async function getVisibleReports() {
  return getVisibleReportsWithClient();
}
