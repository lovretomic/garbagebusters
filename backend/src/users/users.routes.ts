import express from "express";
import { requireAdmin } from "../auth/admin.middleware";
import { getAllUsers, getUserById, createAdminUser, updateUserById } from "./users.controller";

const router = express.Router();

router.use(requireAdmin);

router.get("/", getAllUsers);
router.get("/:id", getUserById);
router.post("/", createAdminUser);
router.patch("/:id", updateUserById);

export default router;
