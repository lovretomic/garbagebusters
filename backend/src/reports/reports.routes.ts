import express from "express";
import {
  getMyReportsController,
  getMyReportByIdController,
  createReportController,
  updateReportController,
  deleteReportController,
  rejectReportController,
  getVisibleReportsController,
} from "./reports.controller";
import { requireAdmin } from "../auth/admin.middleware";

const router = express.Router();

router.get("/me", getMyReportsController);
router.get("/visible", getVisibleReportsController);
router.get("/:id", getMyReportByIdController);
router.post("/", createReportController);
router.patch("/:id", updateReportController);
router.delete("/:id", deleteReportController);
router.patch("/:id/reject", requireAdmin, rejectReportController);

export default router;
