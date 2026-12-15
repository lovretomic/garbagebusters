import { prisma } from "../lib/prisma";

export async function changeReportCategory(
  reportId: number,
  category: string,
) {
  const result = await prisma.report.updateMany({
    where: {
      ID_Report: reportId,
      report_status: {
        not: "Odbačeno",
      },
    },
    data: {
      category,
    },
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