import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Persists a base64-encoded branch report photo to public/uploads/
 * and returns the public relative URL.
 */
export async function saveUploadedReportImage(
  base64Data: string,
  mimeType: string
): Promise<string> {
  const ext = MIME_TO_EXT[mimeType.toLowerCase()] ?? "jpg";
  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  await mkdir(uploadsDir, { recursive: true });

  const fileName = `report-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  const filePath = path.join(uploadsDir, fileName);
  const buffer = Buffer.from(base64Data, "base64");

  if (buffer.byteLength === 0 || buffer.byteLength > 10 * 1024 * 1024) {
    throw new Error("Ukuran foto tidak valid (maksimal 10MB).");
  }

  await writeFile(filePath, buffer);
  return `/uploads/${fileName}`;
}
