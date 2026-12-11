import { prisma } from "../lib/prisma";

export async function getPendingAssociations() {
  return prisma.eco_Association.findMany({
    where: {
      is_approved: false,
    },
    select: {
      ID_User: true,
      is_approved: true,
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
    orderBy: {
      ID_User: "asc",
    },
  });
}

export async function approveAssociation(associationId: number) {
  const result = await prisma.eco_Association.updateMany({
    where: {
      ID_User: associationId,
      is_approved: false,
    },
    data: {
      is_approved: true,
    },
  });

  if (result.count === 0) {
    return null;
  }

  return prisma.eco_Association.findUnique({
    where: {
      ID_User: associationId,
    },
    select: {
      ID_User: true,
      is_approved: true,
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
  });
}
