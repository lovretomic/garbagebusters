import express from "express";
import {
  getClosureRequestsController,
  approveClosureRequestController,
  rejectClosureRequestController,
} from "./closure-requests.controller";

const router = express.Router();

router.get("/", getClosureRequestsController);
router.patch("/:reportId/approve", approveClosureRequestController);
router.patch("/:reportId/reject", rejectClosureRequestController);

export default router;
