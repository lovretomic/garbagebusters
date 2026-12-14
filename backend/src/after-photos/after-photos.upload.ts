import multer from "multer";

const fileFilter: multer.Options["fileFilter"] = (req, file, callback) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if(allowedTypes.includes(file.mimetype)) {
        callback(null, true);
    } else {
        callback(new Error("Only JPG, PNG and WEBP images are allowed."))
    }
};

export const uploadAfterPhotos = multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits:{
        fileSize: 5 * 1024 * 1024,
        files: 10,
    },
});