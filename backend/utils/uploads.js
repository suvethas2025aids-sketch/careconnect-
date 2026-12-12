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

export async function validateDocumentSignature(file) {
  if (!file) return true;
  const signature = await fs.promises.readFile(file.path);
  if (file.mimetype === 'application/pdf') {
    return signature.subarray(0, 5).toString() === '%PDF-';
  }
  if (file.mimetype === 'image/png') {
    return signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  return file.mimetype === 'image/jpeg' &&
    signature[0] === 255 && signature[1] === 216 && signature[2] === 255;
}
