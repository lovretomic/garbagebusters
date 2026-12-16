import express from "express";
import {
  getClosureRequestsController,
  approveClosureRequestController,
} from "./closure-requests.controller";

const router = express.Router();

router.get("/", getClosureRequestsController);
router.patch("/:reportId/approve", approveClosureRequestController);

export default router;
