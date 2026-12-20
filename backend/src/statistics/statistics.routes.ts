import { Router } from "express";
import { requireAdmin } from "../auth/admin.middleware";
import { prisma } from "../lib/prisma";

const router = Router();

type MonthlyStatistics = {
  id: string;
  month: string;
  total_reports: number;
  cleaned_reports: number;
};

router.get("/", requireAdmin, async (_req, res) => {
  try {
    const reports = await prisma.report.findMany({
      select: {
        Report_date: true,
        report_status: true,
      },
    });

    const monthlyStats = new Map<string, MonthlyStatistics>();

    for (const report of reports) {
      const month = report.Report_date.toISOString().slice(0, 7);

      if (!monthlyStats.has(month)) {
        monthlyStats.set(month, {
          id: month,
          month,
          total_reports: 0,
          cleaned_reports: 0,
        });
      }

      const stats = monthlyStats.get(month)!;

      stats.total_reports++;

      if (report.report_status === "Očišćeno") {
        stats.cleaned_reports++;
      }
    }

    const result = Array.from(monthlyStats.values())
      .map((stats) => ({
        ...stats,
        success_rate: Math.round((stats.cleaned_reports / stats.total_reports) * 1000) / 10,
      }))
      .sort((a, b) => b.month.localeCompare(a.month));

    res.status(200).json(result);
  } catch (error) {
    console.error("Failed to fetch statistics:", error);

    res.status(500).json({
      message: "Failed to fetch statistics.",
    });
  }
});

export default router;
