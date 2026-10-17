import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { normalizeBackdrop, readBackdropBody } from "../src/lib/backdrop";
import { MAX_BACKDROP_BYTES } from "../src/lib/preferences";

describe("backdrop image processing", () => {
  it("resizes uploaded pixels and strips metadata before storage", async () => {
    const input = await sharp({
      create: { width: 2400, height: 1350, channels: 3, background: "#449988" },
    })
      .withMetadata()
      .png()
      .toBuffer();
    const output = await normalizeBackdrop(input);
    const metadata = await sharp(output.data).metadata();
    expect(metadata).toMatchObject({
      format: "jpeg",
      width: 1920,
      height: 1080,
    });
    expect(metadata.exif).toBeUndefined();
    expect(metadata.icc).toBeUndefined();
    expect(output.data.length).toBeLessThanOrEqual(1024 * 1024);
  });
  it("rejects undersized images", async () => {
    const input = await sharp({
      create: { width: 100, height: 100, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    await expect(normalizeBackdrop(input)).rejects.toMatchObject({
      status: 400,
    });
  });
  it.each([
    Buffer.from("not an image"),
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450"/></svg>',
    ),
  ])(
    "rejects unsupported payloads regardless of claimed MIME type",
    async (input) => {
      await expect(normalizeBackdrop(input)).rejects.toMatchObject({
        status: 400,
      });
    },
  );
  it("limits streamed bodies even when no Content-Length is supplied", async () => {
    const request = new Request("https://convocab.test/api/backdrop", {
      method: "PUT",
      body: new Uint8Array(MAX_BACKDROP_BYTES + 1),
    });
    await expect(readBackdropBody(request)).rejects.toMatchObject({
      status: 413,
    });
  });
  it("rejects a declared oversized body before reading it", async () => {
    const request = new Request("https://convocab.test/api/backdrop", {
      method: "PUT",
      headers: { "content-length": String(MAX_BACKDROP_BYTES + 1) },
      body: "small",
    });
    await expect(readBackdropBody(request)).rejects.toMatchObject({
      status: 413,
    });
  });
});
