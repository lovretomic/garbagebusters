import { Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma";

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.user) {
    res.status(401).json({
      message: "You must be logged in.",
    });
    return;
  }

  next();
}

export async function requireCitizen(
  req: Request,
  res: Response,
  next: NextFunction,
  client: Pick<typeof prisma, "citizen"> = prisma,
): Promise<void> {
  const userId = req.session.user?.id;

  if (!userId) {
    res.status(401).json({
      message: "Authentication required.",
    });
    return;
  }

  try {
    const citizen = await client.citizen.findUnique({
      where: {
        ID_User: userId,
      },
      select: {
        ID_User: true,
      },
    });

    if (!citizen) {
      res.status(403).json({
        message: "Citizen access required.",
      });
      return;
    }

    next();
  } catch (error) {
    console.error("Citizen authorization failed:", error);

    res.status(500).json({
      message: "Failed to verify citizen permissions.",
    });
  }
}
