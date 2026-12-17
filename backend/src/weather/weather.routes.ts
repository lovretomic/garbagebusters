import express from "express";
import { getActionWeatherController } from "./weather.controller";

const router = express.Router();

router.get("/actions/:actionId", getActionWeatherController);

export default router;
