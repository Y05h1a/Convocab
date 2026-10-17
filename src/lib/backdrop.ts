import "server-only";
import sharp from "sharp";
import { HttpError } from "./http";
import {
  MAX_BACKDROP_BYTES,
  validateBackdropDimensions,
  backdropHelp,
} from "./preferences";

export async function readBackdropBody(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BACKDROP_BYTES)
    throw new HttpError(413, "Choose an image under 4 MB.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Choose an image to upload.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BACKDROP_BYTES)
        throw new HttpError(413, "Choose an image under 4 MB.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks);
}
export async function normalizeBackdrop(input: Buffer) {
  if (!input.length || input.length > MAX_BACKDROP_BYTES)
    throw new HttpError(413, "Choose an image under 4 MB.");
  try {
    const options = { limitInputPixels: 24_000_000, failOn: "error" as const };
    const metadata = await sharp(input, options).metadata();
    if (
      !metadata.format ||
      !["jpeg", "png", "webp"].includes(metadata.format) ||
      (metadata.pages ?? 1) > 1 ||
      !validateBackdropDimensions(metadata.width ?? 0, metadata.height ?? 0)
    )
      throw new HttpError(400, backdropHelp);
    // Re-encode pixels to remove metadata and active/unsupported file content.
    let output = await sharp(input, options)
      .rotate()
      .resize(1920, 1920, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    if (output.data.length > 1024 * 1024)
      output = await sharp(input, options)
        .rotate()
        .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 70 })
        .toBuffer({ resolveWithObject: true });
    if (output.data.length > 1024 * 1024)
      throw new HttpError(
        400,
        "This image is too complex to save. Try a smaller image.",
      );
    return output;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, `This image could not be read. ${backdropHelp}`);
  }
}
