import { Router } from "express";
import { requireAdmin } from "../auth/admin.middleware";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/", requireAdmin, async (_req, res) => {
  try {
    const reports = await prisma.report.findMany({
      select: {
        ID_Report: true,
        GPS_coordinates: true,
        photos_before: true,
        photos_after: true,
        category: true,
        waste_volume: true,
        report_status: true,
        Report_date: true,
        ID_Action: true,
        ID_User: true,
        ID_Warden: true,
      },
      orderBy: [{ Report_date: "desc" }, { ID_Report: "desc" }],
    });

    res.status(200).json(
      reports.map(({ ID_Report, ...report }) => ({
        id: ID_Report,
        ...report,
      })),
    );
  } catch (error) {
    console.error("Failed to fetch reports:", error);

    res.status(500).json({
      message: "Failed to fetch reports.",
    });
  }
});

export default router;
