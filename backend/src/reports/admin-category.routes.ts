import { Router } from "express";
import { requireAdmin } from "../auth/admin.middleware";
import { updateReportCategoryController } from "./admin-category.controller";

const router = Router();

router.patch(
  "/:id/category",
  requireAdmin,
  updateReportCategoryController,
);

export default router;