import { Router } from "express";
import { requireAdmin } from "../auth/admin.middleware";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/", requireAdmin, async (_req, res) => {
  try {
    const associations = await prisma.eco_Association.findMany({
      select: {
        ID_User: true,
        is_approved: true,
        user: { select: { name: true, email: true } },
      },
      orderBy: { ID_User: "asc" },
    });

    res.json(
      associations.map(({ ID_User, is_approved, user }) => ({
        id: ID_User,
        name: user.name,
        email: user.email,
        is_approved,
      })),
    );
  } catch (error) {
    console.error("Failed to fetch associations:", error);
    res.status(500).json({ message: "Failed to fetch associations." });
  }
});

export default router;
