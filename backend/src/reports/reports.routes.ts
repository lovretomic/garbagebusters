import express from "express";
import {
  getMyReportsController,
  getMyReportByIdController,
  createReportController,
  updateReportController,
  deleteReportController,
} from "./reports.controller";
import listReportsRoutes from "./list-reports.routes";

const router = express.Router();

router.get("/me", getMyReportsController);
router.get("/:id", getMyReportByIdController);
router.post("/", createReportController);
router.patch("/:id", updateReportController);
router.delete("/:id", deleteReportController);
router.use(listReportsRoutes);

export default router;
