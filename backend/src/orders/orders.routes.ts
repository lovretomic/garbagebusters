import { Router } from "express";
import { requireAdmin } from "../auth/admin.middleware";
import {
  createOrderController,
  getOrderByIdController,
  getOrdersController,
} from "./orders.controller";

const router = Router();

router.get("/", requireAdmin, getOrdersController);
router.get("/:id", requireAdmin, getOrderByIdController);
router.post("/", requireAdmin, createOrderController);

export default router;
