import { Request, Response } from "express";
import { getPendingAssociations, approveAssociation } from "./associations.service";
import { AppError } from "../error-handling/app.error";

export async function getPendingAssociationsController(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const associations = await getPendingAssociations();

    res.status(200).json(associations);
  } catch (error) {
    console.error("Failed to fetch pending associations:", error);

    res.status(500).json({
      message: "Failed to fetch pending associations.",
    });
  }
}

export async function approveAssociationController(req: Request, res: Response): Promise<void> {
  const associationId = Number(req.params.id);

  if (!Number.isSafeInteger(associationId) || associationId <= 0) {
    res.status(400).json({
      message: "Invalid association ID.",
    });
    return;
  }

  try {
    const association = await approveAssociation(associationId);

    res.status(200).json(association);
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        message: error.message,
      });
      return;
    }

    console.error("Failed to approve association:", error);

    res.status(500).json({
      message: "Failed to approve association.",
    });
  }
}
