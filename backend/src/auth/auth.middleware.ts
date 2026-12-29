import { Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma";

export async function requireNotBlocked(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.session.user) {
    next();
    return;
  }

  if (req.method === "POST" && req.path === "/auth/logout") {
    next();
    return;
  }

  try {
    const user = await prisma.app_User.findUnique({
      where: { ID_User: req.session.user.id },
      select: { is_blocked: true },
    });

    if (!user) {
      req.session.destroy(() => undefined);
      res.status(401).json({ message: "Authentication required." });
      return;
    }

    if (user.is_blocked) {
      req.session.destroy((error) => {
        if (error) {
          console.error("Failed to invalidate blocked session:", error);
          res.status(500).json({ message: "Failed to invalidate session." });
          return;
        }

        res.clearCookie("connect.sid");
        res.status(403).json({ message: "User account is blocked." });
      });
      return;
    }

    next();
  } catch (error) {
    console.error("Failed to check blocked user:", error);
    res.status(500).json({ message: "Failed to verify account status." });
  }
}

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
