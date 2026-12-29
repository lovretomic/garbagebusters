import { Request, Response } from "express";
import { AppError } from "../error-handling/app.error";
import { createOrder, getOrderById, getOrders } from "./orders.service";

function isValidPrismaInt(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
  );
}

export function parseOrderId(value: unknown): number | null {
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) {
    return null;
  }

  const id = Number(value);
  return id > 0 && id <= 2147483647 ? id : null;
}

export async function createOrderController(req: Request, res: Response): Promise<void> {
  const wardenId = req.session.user?.id;

  if (!wardenId) {
    res.status(401).json({
      message: "Authentication required.",
    });
    return;
  }

  const body: unknown = req.body;

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({
      message: "Invalid request data.",
    });
    return;
  }

  const input = body as Record<string, unknown>;
  const fields = Object.keys(input);
  const allowedFields = ["ID_Report", "company_name"];

  if (fields.length !== 2 || fields.some((field) => !allowedFields.includes(field))) {
    res.status(400).json({
      message: "Invalid or unsupported fields.",
    });
    return;
  }

  const reportId = input.ID_Report;
  const companyName = typeof input.company_name === "string" ? input.company_name.trim() : "";

  if (!isValidPrismaInt(reportId)) {
    res.status(400).json({
      message: "Invalid ID_Report.",
    });
    return;
  }

  if (!companyName) {
    res.status(400).json({
      message: "Invalid company_name.",
    });
    return;
  }

  try {
    const order = await createOrder(wardenId, reportId, companyName);
    res.status(201).json(order);
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        message: error.message,
      });
      return;
    }

    console.error("Failed to create official sanitation order:", error);
    res.status(500).json({
      message: "Failed to create official sanitation order.",
    });
  }
}

export async function getOrdersController(_req: Request, res: Response): Promise<void> {
  try {
    const orders = await getOrders();
    res.status(200).json(orders);
  } catch (error) {
    console.error("Failed to fetch sanitation orders:", error);
    res.status(500).json({
      message: "Failed to fetch sanitation orders.",
    });
  }
}

export async function getOrderByIdController(req: Request, res: Response): Promise<void> {
  const orderId = parseOrderId(req.params.id);

  if (orderId === null) {
    res.status(400).json({
      message: "Invalid order ID.",
    });
    return;
  }

  try {
    const order = await getOrderById(orderId);
    res.status(200).json(order);
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        message: error.message,
      });
      return;
    }

    console.error("Failed to fetch sanitation order:", error);
    res.status(500).json({
      message: "Failed to fetch sanitation order.",
    });
  }
}
