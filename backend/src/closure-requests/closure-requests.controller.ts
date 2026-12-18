import { Request, Response } from "express";
import {
  getClosureRequests as getClosureRequestsService,
  approveClosureRequest as approveClosureRequestService,
  rejectClosureRequest as rejectClosureRequestService,
} from "./closure-requests.service";
import { AppError } from "../error-handling/app.error";

export async function getClosureRequestsController(req: Request, res: Response) {
  const userID = req.session.user?.id;

  if (!userID) {
    throw new AppError("Authentication required", 401);
  }

  const requests = await getClosureRequestsService(userID);

  res.status(200).json(requests);
}

export async function approveClosureRequestController(req: Request, res: Response) {
  const userID = req.session.user?.id;

  if (!userID) {
    throw new AppError("Authentication required", 401);
  }

  const reportID = Number(req.params.reportId);

  if (!Number.isSafeInteger(reportID) || reportID <= 0) {
    throw new AppError("Invalid report ID.", 400);
  }

  const report = await approveClosureRequestService(userID, reportID);

  res.status(200).json({
    message: "Closure request approved.",
    report,
  });
}

export async function rejectClosureRequestController(req: Request, res: Response) {
  const userID = req.session.user?.id;

  if (!userID) {
    throw new AppError("Authentication required", 401);
  }

  const reportID = Number(req.params.reportId);

  if (!Number.isSafeInteger(reportID) || reportID <= 0) {
    throw new AppError("Invalid report ID.", 400);
  }

  const report = await rejectClosureRequestService(userID, reportID);

  res.status(200).json({
    message: "Closure request rejected.",
    report,
  });
}
