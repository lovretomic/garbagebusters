import { Request, Response } from "express";
import { changeReportCategory } from "./admin-category.service";

export async function updateReportCategoryController(
  req: Request,
  res: Response,
): Promise<void> {
  const reportId = Number(req.params.id);

  if (!Number.isSafeInteger(reportId) || reportId <= 0) {
    res.status(400).json({
      message: "Invalid report ID.",
    });
    return;
  }

  const body: unknown = req.body;

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({
      message: "Invalid report data.",
    });
    return;
  }

  const input = body as Record<string, unknown>;

  if (
    Object.keys(input).length !== 1 ||
    typeof input.category !== "string" ||
    !input.category.trim() ||
    input.category.trim().length > 100
  ) {
    res.status(400).json({
      message: "Invalid or unsupported category.",
    });
    return;
  }

  try {
    const report = await changeReportCategory(
      reportId,
      input.category.trim(),
    );

    if (!report) {
      res.status(404).json({
        message: "Report not found or already rejected.",
      });
      return;
    }

    res.status(200).json({
      ...report,
      id: report.ID_Report,
    });
  } catch (error) {
    console.error("Failed to change report category:", error);

    res.status(500).json({
      message: "Failed to change report category.",
    });
  }
}