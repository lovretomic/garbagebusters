import { Request, Response } from "express";
import {
  getPendingAssociations,
  approveAssociation,
  rejectAssociation,
} from "./associations.service";
import { AppError } from "../error-handling/app.error";

export function parseAssociationId(value: unknown): number | null {
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) {
    return null;
  }

  const id = Number(value);
  return id > 0 && id <= 2147483647 ? id : null;
}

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
  const associationId = parseAssociationId(req.params.id);

  if (associationId === null) {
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

export async function rejectAssociationController(req: Request, res: Response): Promise<void> {
  const associationId = parseAssociationId(req.params.id);

  if (associationId === null) {
    res.status(400).json({
      message: "Invalid association ID.",
    });
    return;
  }

  try {
    const association = await rejectAssociation(associationId);

    res.status(200).json(association);
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        message: error.message,
      });
      return;
    }

    console.error("Failed to reject association:", error);

    res.status(500).json({
      message: "Failed to reject association.",
    });
  }
}
