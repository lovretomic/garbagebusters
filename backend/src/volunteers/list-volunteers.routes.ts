import { Router } from "express";
import { requireAdmin } from "../auth/admin.middleware";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/", requireAdmin, async (_req, res) => {
  try {
    const volunteers = await prisma.volunteers.findMany({
      select: {
        ID_User: true,
        ID_Action: true,
        signup_time: true,
        citizen: {
          select: {
            user: {
              select: {
                name: true,
                surname: true,
                email: true,
              },
            },
          },
        },
        action: {
          select: {
            name: true,
            action_date: true,
          },
        },
      },
      orderBy: {
        signup_time: "desc",
      },
    });

    res.status(200).json(
      volunteers.map((volunteer) => ({
        id: `${volunteer.ID_User}-${volunteer.ID_Action}`,
        ID_User: volunteer.ID_User,
        ID_Action: volunteer.ID_Action,
        name: volunteer.citizen.user.name,
        surname: volunteer.citizen.user.surname,
        email: volunteer.citizen.user.email,
        action_name: volunteer.action.name,
        action_date: volunteer.action.action_date,
        signup_time: volunteer.signup_time,
      })),
    );
  } catch (error) {
    console.error("Failed to fetch volunteers:", error);

    res.status(500).json({
      message: "Failed to fetch volunteers.",
    });
  }
});

export default router;
