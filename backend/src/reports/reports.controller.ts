import { Request, Response } from "express";
import {
  getMyReports,
  getMyReportById,
  createReport,
  updateReport,
  deleteReport,
  rejectReport,
  getVisibleReports,
  getActiveReportsForAssociation,
  getActiveReportForAssociation,
  type UpdateReportInput,
} from "./reports.service";
import { AppError } from "../error-handling/app.error";
import { cloudinary } from "../lib/cloudinary";

export async function getActiveReportsController(req: Request, res: Response): Promise<void> {
  const userId = req.session.user?.id;

  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const reports = await getActiveReportsForAssociation(userId);

    if (reports === null) {
      res.status(403).json({ message: "Approved eco-association required." });
      return;
    }

    res.status(200).json(reports);
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({ message: error.message });
      return;
    }

    console.error("Failed to fetch active reports:", error);
    res.status(500).json({ message: "Failed to fetch active reports." });
  }
}

export async function getActiveReportByIdController(req: Request, res: Response): Promise<void> {
  const userId = req.session.user?.id;

  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const rawReportId = req.params.id;
  const reportId =
    typeof rawReportId === "string" && /^[0-9]+$/.test(rawReportId) ? Number(rawReportId) : NaN;

  if (!Number.isSafeInteger(reportId) || reportId <= 0 || reportId > 2147483647) {
    res.status(400).json({ message: "Invalid report ID.", field: "id" });
    return;
  }

  try {
    const report = await getActiveReportForAssociation(userId, reportId);

    if (report === null) {
      res.status(404).json({ message: "Report not found or not accessible." });
      return;
    }

    res.status(200).json(report);
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({ message: error.message });
      return;
    }

    console.error("Failed to fetch active report:", error);
    res.status(500).json({ message: "Failed to fetch active report." });
  }
}

const MAX_TEXT_FIELD_LENGTH = 100;

function coordinatesFromString(value: string): string | null {
  const parts = value.split(",");

  if (parts.length !== 2) {
    return null;
  }

  const values = parts.map((part) => part.trim());

  if (values.some((part) => part.length === 0)) {
    return null;
  }

  const decimalPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

  if (values.some((part) => !decimalPattern.test(part))) {
    return null;
  }

  const latitude = Number(values[0]);
  const longitude = Number(values[1]);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return `${values[0]},${values[1]}`;
}

function textField(
  body: Record<string, unknown>,
  field: string,
): { value: string } | { error: string } {
  const value = body[field];

  if (value === undefined) {
    return { error: `Missing ${field}.` };
  }

  if (typeof value !== "string") {
    return { error: `${field} must be provided exactly once as text.` };
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return { error: `${field} must not be empty.` };
  }

  if (trimmed.length > MAX_TEXT_FIELD_LENGTH) {
    return { error: `${field} is too long.` };
  }

  return { value: trimmed };
}

type UploadedPhoto = { secureUrl: string; publicId: string };

async function cleanupReportPhoto(publicId: string): Promise<void> {
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (error) {
    console.error(
      "Failed to clean up report photo:",
      error instanceof Error ? error.name : "unknown",
    );
  }
}

async function uploadReportPhoto(file: Express.Multer.File): Promise<UploadedPhoto> {
  const uploaded = await new Promise<UploadedPhoto>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "ecosentry/report-photos",
        resource_type: "image",
        allowed_formats: ["jpg", "png", "webp"],
      },
      (error, result) => {
        if (error || !result?.public_id) {
          reject(error ?? new Error("Cloudinary upload failed."));
          return;
        }

        resolve({ secureUrl: result.secure_url, publicId: result.public_id });
      },
    );

    stream.end(file.buffer);
  });

  if (
    typeof uploaded.secureUrl !== "string" ||
    !uploaded.secureUrl.startsWith("https://") ||
    !URL.canParse(uploaded.secureUrl)
  ) {
    await cleanupReportPhoto(uploaded.publicId);
    throw new Error("Cloudinary returned an invalid secure URL.");
  }

  return uploaded;
}

export async function getMyReportsController(req: Request, res: Response): Promise<void> {
  const userId = req.session.user?.id;

  if (!userId) {
    res.status(401).json({
      message: "Authentication required.",
    });
    return;
  }

  try {
    const reports = await getMyReports(userId);
    res.status(200).json(reports);
  } catch (error) {
    console.error("Failed to fetch user reports:", error);

    res.status(500).json({
      message: "Failed to fetch reports.",
    });
  }
}

export async function createReportController(req: Request, res: Response): Promise<void> {
  const userId = req.session.user?.id;

  if (!userId) {
    res.status(401).json({
      message: "Authentication required.",
    });
    return;
  }

  if (!req.is("multipart/form-data")) {
    res
      .status(415)
      .json({ message: "Report creation requires multipart/form-data.", field: "photo" });
    return;
  }

  if (!req.file) {
    res.status(400).json({ message: "Photo is required.", field: "photo" });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const forbiddenFields = ["photos_before", "photos_after", "ID_User", "report_status"];
  const forbiddenField = forbiddenFields.find((field) =>
    Object.prototype.hasOwnProperty.call(body, field),
  );

  if (forbiddenField) {
    res.status(400).json({
      message: `${forbiddenField} cannot be provided by the client.`,
      field: forbiddenField,
    });
    return;
  }

  const allowedFields = ["GPS_coordinates", "category", "waste_volume"];
  const unsupportedField = Object.keys(body).find((field) => !allowedFields.includes(field));

  if (unsupportedField) {
    res
      .status(400)
      .json({ message: `Unsupported field ${unsupportedField}.`, field: unsupportedField });
    return;
  }

  const coordinatesInput = textField(body, "GPS_coordinates");

  if ("error" in coordinatesInput) {
    res.status(400).json({ message: coordinatesInput.error, field: "GPS_coordinates" });
    return;
  }

  const coordinates = coordinatesFromString(coordinatesInput.value);

  if (!coordinates) {
    res.status(400).json({
      message:
        "GPS_coordinates must contain exactly two decimal coordinates in latitude,longitude format.",
      field: "GPS_coordinates",
    });
    return;
  }

  const categoryInput = textField(body, "category");

  if ("error" in categoryInput) {
    res.status(400).json({ message: categoryInput.error, field: "category" });
    return;
  }

  let wasteVolume: number | null = null;

  if (Object.prototype.hasOwnProperty.call(body, "waste_volume")) {
    const volumeInput = textField(body, "waste_volume");

    if ("error" in volumeInput) {
      res.status(400).json({ message: volumeInput.error, field: "waste_volume" });
      return;
    }

    const decimalPattern = /^[+]?(?:\d+(?:\.\d*)?|\.\d+)$/;

    if (!decimalPattern.test(volumeInput.value)) {
      res.status(400).json({
        message: "waste_volume must be a finite decimal number greater than 0.",
        field: "waste_volume",
      });
      return;
    }

    wasteVolume = Number(volumeInput.value);

    if (!Number.isFinite(wasteVolume) || wasteVolume <= 0) {
      res.status(400).json({
        message: "waste_volume must be a finite decimal number greater than 0.",
        field: "waste_volume",
      });
      return;
    }
  }

  let uploadedPhoto: UploadedPhoto;

  try {
    uploadedPhoto = await uploadReportPhoto(req.file);
  } catch (error) {
    console.error("Report photo upload failed:", error instanceof Error ? error.name : "unknown");
    res.status(502).json({ message: "Photo upload service is unavailable." });
    return;
  }

  let report: Awaited<ReturnType<typeof createReport>>;

  try {
    report = await createReport(userId, {
      GPS_coordinates: coordinates,
      photos_before: uploadedPhoto.secureUrl,
      category: categoryInput.value,
      waste_volume: wasteVolume,
    });
  } catch (error) {
    await cleanupReportPhoto(uploadedPhoto.publicId);
    console.error("Failed to create report:", error instanceof Error ? error.name : "unknown");
    res.status(500).json({
      message: "Failed to create report.",
    });
    return;
  }

  res.status(201).json(report);
}

export async function updateReportController(req: Request, res: Response): Promise<void> {
  const userId = req.session.user?.id;

  if (!userId) {
    res.status(401).json({
      message: "Authentication required.",
    });
    return;
  }

  const reportId = Number(req.params.id);

  if (!Number.isSafeInteger(reportId) || reportId <= 0) {
    res.status(400).json({
      message: "Invalid report ID.",
    });
    return;
  }

  const body: unknown = req.body;

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({
      message: "Invalid report data.",
    });
    return;
  }

  const input = body as Record<string, unknown>;

  if (Object.prototype.hasOwnProperty.call(input, "photos_before")) {
    res.status(400).json({
      message: "Photo changes are not supported through PATCH.",
      field: "photos_before",
    });
    return;
  }

  const allowedFields = ["GPS_coordinates", "category", "waste_volume"];

  const fields = Object.keys(input);

  if (fields.length === 0 || fields.some((field) => !allowedFields.includes(field))) {
    res.status(400).json({
      message: "Invalid or unsupported fields.",
    });
    return;
  }

  const data: UpdateReportInput = {};

  if ("category" in input) {
    const category = textField(input, "category");

    if ("error" in category) {
      res.status(400).json({ message: category.error, field: "category" });
      return;
    }

    data.category = category.value;
  }

  if ("GPS_coordinates" in input) {
    const gps = textField(input, "GPS_coordinates");

    if ("error" in gps) {
      res.status(400).json({ message: gps.error, field: "GPS_coordinates" });
      return;
    }

    const coordinates = coordinatesFromString(gps.value);

    if (!coordinates) {
      res.status(400).json({
        message:
          "GPS_coordinates must contain exactly two decimal coordinates in latitude,longitude format.",
        field: "GPS_coordinates",
      });
      return;
    }

    data.GPS_coordinates = coordinates;
  }

  if ("waste_volume" in input) {
    const volume = input.waste_volume;

    if (typeof volume !== "number" || !Number.isFinite(volume) || volume <= 0) {
      res.status(400).json({
        message: "Invalid waste_volume.",
      });
      return;
    }

    data.waste_volume = volume;
  }

  try {
    const report = await updateReport(userId, reportId, data);

    if (!report) {
      res.status(404).json({
        message: "Report not found or cannot be edited.",
      });
      return;
    }

    res.status(200).json(report);
  } catch (error) {
    console.error("Failed to update report:", error);

    res.status(500).json({
      message: "Failed to update report.",
    });
  }
}

export async function deleteReportController(req: Request, res: Response): Promise<void> {
  const userId = req.session.user?.id;

  if (!userId) {
    res.status(401).json({
      message: "Authentication required.",
    });
    return;
  }

  const reportId = Number(req.params.id);

  if (!Number.isSafeInteger(reportId) || reportId <= 0) {
    res.status(400).json({
      message: "Invalid report ID.",
    });
    return;
  }

  try {
    const deleted = await deleteReport(userId, reportId);

    if (!deleted) {
      res.status(404).json({
        message: "Report not found or cannot be deleted.",
      });
      return;
    }

    res.status(204).send();
  } catch (error) {
    console.error("Failed to delete report:", error);

    res.status(500).json({
      message: "Failed to delete report.",
    });
  }
}

export async function getMyReportByIdController(req: Request, res: Response): Promise<void> {
  const userId = req.session.user?.id;

  if (!userId) {
    res.status(401).json({
      message: "Authentication required.",
    });
    return;
  }

  const reportId = Number(req.params.id);

  if (!Number.isSafeInteger(reportId) || reportId <= 0) {
    res.status(400).json({
      message: "Invalid report ID.",
    });
    return;
  }

  try {
    const report = await getMyReportById(userId, reportId);

    if (!report) {
      res.status(404).json({
        message: "Report not found.",
      });
      return;
    }

    res.status(200).json(report);
  } catch (error) {
    console.error("Failed to fetch report:", error);

    res.status(500).json({
      message: "Failed to fetch report.",
    });
  }
}

export async function rejectReportControllerWithService(
  req: Request,
  res: Response,
  reject: typeof rejectReport,
): Promise<void> {
  const reportId = Number(req.params.id);

  if (!Number.isSafeInteger(reportId) || reportId <= 0) {
    res.status(400).json({
      message: "Invalid report ID.",
    });
    return;
  }

  try {
    const report = await reject(reportId);

    if (!report) {
      res.status(404).json({
        message: "Report not found or already rejected.",
      });
      return;
    }

    res.status(200).json({
      ...report,
      id: report.ID_Report,
    });
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        message: error.message,
      });
      return;
    }

    console.error("Failed to reject report:", error);

    res.status(500).json({
      message: "Failed to reject report.",
    });
  }
}

export async function rejectReportController(req: Request, res: Response): Promise<void> {
  return rejectReportControllerWithService(req, res, rejectReport);
}

export async function getVisibleReportsControllerWithService(
  _req: Request,
  res: Response,
  getReports: typeof getVisibleReports,
): Promise<void> {
  try {
    const reports = await getReports();

    res.status(200).json(reports);
  } catch (error) {
    console.error("Failed to fetch visible reports:", error);

    res.status(500).json({
      message: "Failed to fetch visible reports.",
    });
  }
}

export async function getVisibleReportsController(req: Request, res: Response): Promise<void> {
  return getVisibleReportsControllerWithService(req, res, getVisibleReports);
}
