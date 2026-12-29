import { Request, Response } from "express";
import { AppError } from "../error-handling/app.error";
import {
  getAllUsers as getAllUsersService,
  createAdminUser as createAdminUserService,
  getUserById as getUserByIdService,
  updateUserById as updateUserByIdService,
  blockUser as blockUserService,
  type UpdateUserInput,
} from "./users.service";

export async function getAllUsers(req: Request, res: Response) {
  try {
    const users = await getAllUsersService();

    res.status(200).json(
      users.map((user) => ({
        ...user,
        id: user.ID_User,
      })),
    );
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    res.status(500).json({
      message: "Can't fetch users.",
    });
  }
}

export async function createAdminUser(req: Request, res: Response) {
  const { name, surname, username, email, password } = req.body ?? {};

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({
      message: "Name is required.",
    });
  }

  if (surname != null && typeof surname !== "string") {
    return res.status(400).json({
      message: "Surname must be text.",
    });
  }

  if (typeof username !== "string" || !username.trim()) {
    return res.status(400).json({
      message: "Username is required.",
    });
  }

  if (username.trim().length > 100) {
    return res.status(400).json({
      message: "Username must be max 100 characters.",
    });
  }

  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({
      message: "A valid email is required.",
    });
  }

  if (typeof password !== "string" || password.length < 8 || password.length > 1024) {
    return res.status(400).json({
      message: "Password must have 8 to 1024 characters.",
    });
  }

  try {
    const user = await createAdminUserService({
      name: name.trim(),
      surname: surname?.trim() || undefined,
      username: username.trim(),
      email: email.trim().toLowerCase(),
      password,
    });

    return res.status(201).json({
      ...user,
      id: user.ID_User,
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") {
      return res.status(409).json({
        message: "Username or email already exists.",
      });
    }

    console.error("Failed to create administrator:", error);

    return res.status(500).json({
      message: "Failed to create administrator.",
    });
  }
}

export async function getUserById(req: Request, res: Response) {
  const userId = Number(req.params.id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(400).json({
      message: "Invalid user ID.",
    });
  }

  try {
    const user = await getUserByIdService(userId);

    return res.status(200).json({
      ...user,
      id: user.ID_User,
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    console.error("Failed to fetch user:", error);

    return res.status(500).json({
      message: "Failed to fetch user.",
    });
  }
}

export async function updateUserById(req: Request, res: Response) {
  const userId = Number(req.params.id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(400).json({
      message: "Invalid user ID.",
    });
  }

  const body: unknown = req.body;

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({
      message: "Invalid user data.",
    });
  }

  const input = body as Record<string, unknown>;
  const fields = Object.keys(input);

  const allowedFields = ["name", "surname"];

  if (fields.length === 0 || fields.some((field) => !allowedFields.includes(field))) {
    return res.status(400).json({
      message: "Invalid or unsupported fields.",
    });
  }

  const data: UpdateUserInput = {};

  if ("name" in input) {
    if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 100) {
      return res.status(400).json({
        message: "Invalid name.",
      });
    }

    data.name = input.name.trim();
  }

  if ("surname" in input) {
    const surname = input.surname;

    if (surname !== null && typeof surname !== "string") {
      return res.status(400).json({
        message: "Invalid surname.",
      });
    }

    if (typeof surname === "string" && surname.trim().length > 100) {
      return res.status(400).json({
        message: "Invalid surname.",
      });
    }

    data.surname = typeof surname === "string" ? surname.trim() || null : null;
  }

  try {
    const user = await updateUserByIdService(userId, data);

    return res.status(200).json({
      ...user,
      id: user.ID_User,
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    console.error("Failed to update user:", error);

    return res.status(500).json({
      message: "Failed to update user.",
    });
  }
}

export async function blockUser(req: Request, res: Response) {
  const rawUserId = req.params.id;
  const userId =
    typeof rawUserId === "string" && /^[0-9]+$/.test(rawUserId) ? Number(rawUserId) : NaN;

  if (!Number.isSafeInteger(userId) || userId < 1 || userId > 2147483647) {
    return res.status(400).json({
      message: "Invalid user ID.",
    });
  }

  if (req.session.user?.id === userId) {
    return res.status(403).json({
      message: "Administrators cannot block themselves.",
    });
  }

  try {
    const user = await blockUserService(userId);
    return res.status(200).json({
      ...user,
      id: user.ID_User,
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    console.error("Failed to block user:", error);
    return res.status(500).json({
      message: "Failed to block user.",
    });
  }
}
