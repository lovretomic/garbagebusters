import { prisma } from "../lib/prisma";
import { AppError } from "../error-handling/app.error";
import { hashPassword } from "../auth/password";

export async function getAllUsers() {
  try {
    return await prisma.app_User.findMany({
      select: {
        ID_User: true,
        name: true,
        surname: true,
        username: true,
        email: true,
        is_blocked: true,
      },
    });
  } catch (error) {
    console.error("Error fetching users:", error);

    throw new AppError("Failed to fetch users.", 500);
  }
}

export async function createAdminUser(data: {
  name: string;
  surname?: string;
  username: string;
  email: string;
  password: string;
}) {
  return prisma.app_User.create({
    data: {
      name: data.name,
      surname: data.surname,
      username: data.username,
      email: data.email,
      password: await hashPassword(data.password),
      admin: {
        create: {},
      },
      warden: {
        create: {},
      },
    },
    select: {
      ID_User: true,
      name: true,
      surname: true,
      username: true,
      email: true,
      is_blocked: true,
    },
  });
}

export async function getUserById(userId: number) {
  const user = await prisma.app_User.findUnique({
    where: {
      ID_User: userId,
    },
    select: {
      ID_User: true,
      name: true,
      surname: true,
      username: true,
      email: true,
      is_blocked: true,
    },
  });

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  return user;
}

export type UpdateUserInput = {
  name?: string;
  surname?: string | null;
};

export async function updateUserById(userId: number, data: UpdateUserInput) {
  const result = await prisma.app_User.updateMany({
    where: {
      ID_User: userId,
    },
    data,
  });

  if (result.count === 0) {
    throw new AppError("User not found.", 404);
  }

  return getUserById(userId);
}

export async function blockUser(userId: number) {
  const target = await prisma.app_User.findUnique({
    where: { ID_User: userId },
    select: {
      is_blocked: true,
      admin: { select: { ID_User: true } },
    },
  });

  if (!target) {
    throw new AppError("User not found.", 404);
  }

  if (target.admin) {
    throw new AppError("Administrators cannot be blocked.", 403);
  }

  if (target.is_blocked) {
    throw new AppError("User is already blocked.", 409);
  }

  const result = await prisma.app_User.updateMany({
    where: {
      ID_User: userId,
      is_blocked: false,
    },
    data: {
      is_blocked: true,
    },
  });

  if (result.count === 0) {
    throw new AppError("User is already blocked.", 409);
  }

  return getUserById(userId);
}
