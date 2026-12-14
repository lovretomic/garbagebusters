
import express from "express";
import { uploadAfterPhotos } from "./after-photos.upload";
import { uploadAfterPhotosController } from "./after-photos.controller";

const router = express.Router();

router.post(
  "/:reportId",
  uploadAfterPhotos.array("photos", 10),
  uploadAfterPhotosController
);

export default router;
