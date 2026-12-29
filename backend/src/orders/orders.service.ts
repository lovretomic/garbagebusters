import { prisma } from "../lib/prisma";
import { AppError } from "../error-handling/app.error";
import { resolveAddressFromCoordinates } from "../lib/google-maps-geocoding";

const INITIAL_ORDER_STATUS = "Izdan";

export async function createOrder(wardenId: number, reportId: number, companyName: string) {
  const order = await prisma.$transaction(async (tx) => {
    const warden = await tx.warden.findUnique({
      where: {
        ID_User: wardenId,
      },
      select: {
        ID_User: true,
      },
    });

    if (!warden) {
      throw new AppError("Warden access required.", 403);
    }

    const report = await tx.report.findUnique({
      where: {
        ID_Report: reportId,
      },
      select: {
        ID_Report: true,
        report_status: true,
      },
    });

    if (!report) {
      throw new AppError("Report not found.", 404);
    }

    const duplicate = await tx.orders.findFirst({
      where: {
        ID_Report: reportId,
      },
      select: {
        ID_Order: true,
      },
    });

    if (duplicate) {
      throw new AppError("An order already exists for this report.", 409);
    }

    if (report.report_status !== "Prijavljeno") {
      throw new AppError("Report is not eligible for official sanitation order creation.", 409);
    }

    const updatedReports = await tx.report.updateMany({
      where: {
        ID_Report: reportId,
        report_status: "Prijavljeno",
      },
      data: {
        report_status: "Službena sanacija",
        ID_Warden: wardenId,
      },
    });

    if (updatedReports.count !== 1) {
      throw new AppError(
        "Report status changed and is no longer eligible for an official sanitation order.",
        409,
      );
    }

    return tx.orders.create({
      data: {
        company_name: companyName,
        order_status: INITIAL_ORDER_STATUS,
        issue_date: new Date(),
        ID_Report: reportId,
        ID_Warden: wardenId,
      },
      include: {
        report: true,
      },
    });
  });

  const addressResolution = await resolveAddressFromCoordinates(order.report.GPS_coordinates);

  return {
    ...order,
    id: order.ID_Order,
    address: addressResolution.address,
    address_available: addressResolution.address_available,
  };
}

export async function getOrders() {
  const orders = await prisma.orders.findMany({
    include: {
      report: true,
    },
    orderBy: [{ issue_date: "desc" }, { ID_Order: "desc" }],
  });

  return orders.map((order) => ({
    ...order,
    id: order.ID_Order,
    address: null,
    address_available: false,
  }));
}

export async function getOrderById(orderId: number) {
  const order = await prisma.orders.findUnique({
    where: {
      ID_Order: orderId,
    },
    include: {
      report: {
        select: {
          GPS_coordinates: true,
          photos_before: true,
          category: true,
          waste_volume: true,
          report_status: true,
          ID_Report: true,
        },
      },
    },
  });

  if (!order) {
    throw new AppError("Order not found.", 404);
  }

  const addressResolution = await resolveAddressFromCoordinates(order.report.GPS_coordinates);

  return {
    ID_Order: order.ID_Order,
    id: order.ID_Order,
    company_name: order.company_name,
    issue_date: order.issue_date,
    order_status: order.order_status,
    ID_Warden: order.ID_Warden,
    ID_Report: order.ID_Report,
    GPS_coordinates: order.report.GPS_coordinates,
    category: order.report.category,
    waste_volume: order.report.waste_volume,
    photos_before: order.report.photos_before,
    report_status: order.report.report_status,
    address: addressResolution.address,
    address_available: addressResolution.address_available,
  };
}
