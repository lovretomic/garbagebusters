import { prisma } from "../lib/prisma";
import { AppError } from "../error-handling/app.error";

export async function getPendingAssociationsWithClient(
  client: Pick<typeof prisma, "eco_Association"> = prisma,
) {
  const associations = await client.eco_Association.findMany({
    where: {
      is_approved: null,
    },
    select: {
      ID_User: true,
      is_approved: true,
      OIB: true,
      region: true,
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

  return associations.map(({ ID_User, is_approved, OIB, region, user }) => ({
    id: ID_User,
    name: user.name,
    email: user.email,
    OIB,
    region,
    is_approved,
  }));
}

export async function getPendingAssociations() {
  return getPendingAssociationsWithClient();
}

async function updatePendingAssociation(
  associationId: number,
  isApproved: boolean,
  client: Pick<typeof prisma, "eco_Association">,
) {
  const association = await client.eco_Association.findUnique({
    where: {
      ID_User: associationId,
    },
    select: {
      is_approved: true,
    },
  });

  if (!association) {
    throw new AppError("Association not found.", 404);
  }

  if (association.is_approved !== null) {
    throw new AppError("Association has already been processed.", 409);
  }

  const result = await client.eco_Association.updateMany({
    where: {
      ID_User: associationId,
      is_approved: null,
    },
    data: {
      is_approved: isApproved,
    },
  });

  if (result.count === 0) {
    throw new AppError("Association has already been processed.", 409);
  }

  const updated = await client.eco_Association.findUnique({
    where: {
      ID_User: associationId,
    },
    select: {
      ID_User: true,
      is_approved: true,
      OIB: true,
      region: true,
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
  });

  if (!updated) {
    throw new AppError("Association not found.", 404);
  }

  return {
    id: updated.ID_User,
    name: updated.user.name,
    email: updated.user.email,
    OIB: updated.OIB,
    region: updated.region,
    is_approved: updated.is_approved,
  };
}

export async function approveAssociationWithClient(
  associationId: number,
  client: Pick<typeof prisma, "eco_Association"> = prisma,
) {
  return updatePendingAssociation(associationId, true, client);
}

export async function approveAssociation(associationId: number) {
  return approveAssociationWithClient(associationId);
}

export async function rejectAssociationWithClient(
  associationId: number,
  client: Pick<typeof prisma, "eco_Association"> = prisma,
) {
  return updatePendingAssociation(associationId, false, client);
}

export async function rejectAssociation(associationId: number) {
  return rejectAssociationWithClient(associationId);
}
