const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const uploadDir = path.join(__dirname, "../uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`);
  },
});

const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedExtensions = new Set([".jpeg", ".jpg", ".png", ".webp"]);
const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedMimeTypes.has(file.mimetype) && allowedExtensions.has(ext)) return cb(null, true);
  return cb(new Error("Only JPEG, PNG and WebP images are allowed"));
};

const multerUpload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 2 },
});

const hasValidImageSignature = (buffer) => {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return true;
  return buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
};

const verifyFiles = async (files) => {
  for (const file of files) {
    const handle = await fs.promises.open(file.path, "r");
    let header;
    try {
      header = Buffer.alloc(12);
      const { bytesRead } = await handle.read(header, 0, 12, 0);
      header = header.subarray(0, bytesRead);
    } finally {
      await handle.close();
    }
    if (!hasValidImageSignature(header)) throw new Error("Uploaded file is not a valid JPEG, PNG or WebP image");
  }
};

const cleanupFiles = async (files) => {
  await Promise.all(files.map((file) => fs.promises.unlink(file.path).catch(() => {})));
};

const runUpload = (parser, getFiles) => (req, res, next) => {
  parser(req, res, async (error) => {
    if (error) {
      const files = req.file ? [req.file] : Object.values(req.files || {}).flat();
      await cleanupFiles(files);
      const tooLarge = error.code === "LIMIT_FILE_SIZE";
      return res.status(tooLarge ? 413 : 400).json({
        success: false,
        message: tooLarge ? "Image must be 5 MB or smaller" : error.message || "Invalid image upload",
      });
    }

    const files = getFiles(req);
    try {
      await verifyFiles(files);
      return next();
    } catch (validationError) {
      await cleanupFiles(files);
      req.file = undefined;
      req.files = undefined;
      return res.status(400).json({ success: false, message: validationError.message });
    }
  });
};

const upload = {
  single(fieldName) {
    return runUpload(multerUpload.single(fieldName), (req) => req.file ? [req.file] : []);
  },
  fields(fields) {
    const maxFiles = fields.reduce((sum, field) => sum + (field.maxCount || 1), 0);
    const parser = multerUpload.fields(fields);
    return runUpload(parser, (req) => Object.values(req.files || {}).flat().slice(0, maxFiles));
  },
};

module.exports = upload;
