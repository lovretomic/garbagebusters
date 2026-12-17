import { Request, Response } from "express";
import { getActionWeather } from "./weather.service";
import { AppError } from "../error-handling/app.error";

export async function getActionWeatherController(req: Request, res: Response) {
  const actionId = Number(req.params.actionId);

  if (!Number.isSafeInteger(actionId) || actionId <= 0) {
    throw new AppError("Invalid action ID.", 400);
  }

  const weather = await getActionWeather(actionId);

  res.status(200).json(weather);
}
