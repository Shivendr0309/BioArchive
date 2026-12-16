const multer = require("multer");
const path = require("path");
const fs = require("fs");

const uploadDir = path.join(__dirname, "../uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
    cb(null, safeName);
  },
});

const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedExtensions = new Set([".jpeg", ".jpg", ".png", ".webp"]);

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedMimeTypes.has(file.mimetype) && allowedExtensions.has(ext)) {
    return cb(null, true);
  }
  return cb(new Error("Only JPEG, PNG and WebP images are allowed"));
};

const multerUpload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

const hasValidImageSignature = (buffer) => {
  // JPEG
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }

  // PNG
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return true;
  }

  // WebP: RIFF....WEBP
  return (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  );
};

// Keep the existing upload.single("image") route interface while checking
// the actual file signature after Multer writes the temporary file.
const upload = {
  single(fieldName) {
    const parseSingleFile = multerUpload.single(fieldName);

    return (req, res, next) => {
      parseSingleFile(req, res, async (error) => {
        if (error) {
          if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
              success: false,
              message: "Image must be 5 MB or smaller",
            });
          }

          return res.status(400).json({
            success: false,
            message: error.message || "Invalid image upload",
          });
        }

        if (!req.file) return next();

        try {
          const handle = await fs.promises.open(req.file.path, "r");
          let header;
          try {
            header = Buffer.alloc(12);
            const { bytesRead } = await handle.read(header, 0, 12, 0);
            header = header.subarray(0, bytesRead);
          } finally {
            await handle.close();
          }

          if (!hasValidImageSignature(header)) {
            await fs.promises.unlink(req.file.path);
            req.file = undefined;
            return res.status(400).json({
              success: false,
              message: "Uploaded file is not a valid JPEG, PNG or WebP image",
            });
          }

          return next();
        } catch (validationError) {
          if (req.file?.path) {
            await fs.promises.unlink(req.file.path).catch(() => {});
          }
          return next(validationError);
        }
      });
    };
  },
};

module.exports = upload;
