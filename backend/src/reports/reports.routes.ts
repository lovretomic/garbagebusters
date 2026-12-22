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
import listReportsRoutes from "./list-reports.routes";
import { requireAdmin } from "../auth/admin.middleware";
import { requireAuth, requireCitizen } from "../auth/auth.middleware";
import { reportPhotoUpload } from "./report-photo.upload";

const router = express.Router();

router.get("/me", getMyReportsController);
router.get("/visible", requireAuth, requireCitizen, getVisibleReportsController);
router.get("/:id", getMyReportByIdController);
router.post("/", requireAuth, requireCitizen, reportPhotoUpload, createReportController);
router.patch("/:id", updateReportController);
router.delete("/:id", deleteReportController);
router.patch("/:id/reject", requireAdmin, rejectReportController);
router.use(listReportsRoutes);

export default router;
