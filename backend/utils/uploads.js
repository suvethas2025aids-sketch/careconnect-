import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';

export function createDocumentUpload(uploadDirectory, label, allowedTypes) {
  const storage = multer.diskStorage({
    destination(req, file, callback) {
      fs.mkdir(uploadDirectory, { recursive: true }, error => callback(error, uploadDirectory));
    },
    filename(req, file, callback) {
      callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
    }
  });

  return multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter(req, file, callback) {
      if (!allowedTypes.includes(file.mimetype)) {
        const error = new Error(`Only ${label} are accepted`);
        error.status = 400;
        return callback(error);
      }
      callback(null, true);
    }
  });
}
