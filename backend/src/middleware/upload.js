const multer = require("multer");
const path = require("path");
const { AppError } = require("../utils/revertParser");

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".txt",
  ".doc",
  ".docx",
  ".json",
]);

const maxMb = Number(process.env.MAX_UPLOAD_MB) || 5;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxMb * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new AppError(
          `Unsupported file type (${ext}). Allowed: PDF, PNG, JPG, TXT, DOC, DOCX.`,
          400
        )
      );
    }
    return cb(null, true);
  },
});

/**
 * Extracts the uploaded file whether sent under field name "deed" or "file".
 */
function getUploadedFile(req) {
  if (req.file) return req.file;
  if (Array.isArray(req.files) && req.files.length > 0) return req.files[0];
  return null;
}

module.exports = {
  upload,
  getUploadedFile,
};
