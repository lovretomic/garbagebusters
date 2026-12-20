import { Router } from "express";
import listAssociationsRoutes from "./list-associations.routes";
import { requireApprovedAssociation } from "../auth/association.middleware";
import { requireAdmin } from "../auth/admin.middleware";
import {
  getPendingAssociationsController,
  approveAssociationController,
} from "./associations.controller";

const router = Router();

router.use(listAssociationsRoutes);

router.get("/me", requireApprovedAssociation, (req, res) => {
  res.status(200).json({
    message: "Approved eco-association.",
    userId: req.session.user?.id,
  });
});

router.get("/pending", requireAdmin, getPendingAssociationsController);
router.patch("/:id/approve", requireAdmin, approveAssociationController);

export default router;
