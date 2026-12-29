import { NextFunction, Request, RequestHandler, Response } from "express";
import multer from "multer";

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

class UnsupportedPhotoTypeError extends Error {}

const fileFilter: multer.Options["fileFilter"] = (_req, file, callback) => {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
    callback(new UnsupportedPhotoTypeError());
    return;
  }

  callback(null, true);
};

const photoUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: MAX_PHOTO_SIZE,
    files: 1,
    fields: 20,
    fieldSize: 4 * 1024,
  },
}).single("photo");

function hasMatchingSignature(file: Express.Multer.File): boolean {
  const { buffer, mimetype } = file;

  if (buffer.length === 0) {
    return false;
  }

  if (mimetype === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimetype === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer.subarray(1, 4).equals(Buffer.from([0x50, 0x4e, 0x47])) &&
      buffer.subarray(4, 8).equals(Buffer.from([0x0d, 0x0a, 0x1a, 0x0a]))
    );
  }

  if (mimetype === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
}

export const reportPhotoUpload: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (!req.is("multipart/form-data")) {
    res
      .status(415)
      .json({ message: "Report creation requires multipart/form-data.", field: "photo" });
    return;
  }

  photoUpload(req, res, (error) => {
    if (error) {
      if (
        error instanceof multer.MulterError &&
        (error.code === "LIMIT_FILE_SIZE" ||
          error.code === "LIMIT_PART_COUNT" ||
          error.code === "LIMIT_FIELD_COUNT")
      ) {
        if (error.code === "LIMIT_FILE_SIZE") {
          res.status(413).json({ message: "Photo exceeds the 5 MiB limit.", field: "photo" });
          return;
        }

        res.status(400).json({ message: "Invalid multipart fields.", field: "photo" });
        return;
      }

      if (error instanceof UnsupportedPhotoTypeError) {
        res.status(415).json({
          message: "Unsupported photo format. Use JPEG, PNG or WebP.",
          field: "photo",
        });
        return;
      }

      res.status(400).json({ message: "Invalid photo upload.", field: "photo" });
      return;
    }

    if (!req.file) {
      res.status(400).json({ message: "Photo is required.", field: "photo" });
      return;
    }

    if (req.file.buffer.length === 0) {
      res.status(400).json({ message: "Photo buffer is empty.", field: "photo" });
      return;
    }

    if (!hasMatchingSignature(req.file)) {
      res.status(415).json({
        message: "Photo content does not match its declared MIME type.",
        field: "photo",
      });
      return;
    }

    next();
  });
};
