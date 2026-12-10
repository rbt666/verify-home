import { describe, expect, it } from "vitest";

import { BasicImageInspector } from "./basic-image-inspector.js";

describe("BasicImageInspector", () => {
  const inspector = new BasicImageInspector();

  it("reads PNG dimensions from the IHDR header", async () => {
    const body = new Uint8Array(24);
    writeUInt32BE(body, 16, 1280);
    writeUInt32BE(body, 20, 720);

    await expect(inspector.inspect({ contentType: "image/png", body })).resolves.toEqual({
      width: 1280,
      height: 720
    });
  });

  it("reads GIF dimensions from the logical screen descriptor", async () => {
    const body = new Uint8Array(10);
    writeUInt16LE(body, 6, 320);
    writeUInt16LE(body, 8, 240);

    await expect(inspector.inspect({ contentType: "image/gif", body })).resolves.toEqual({
      width: 320,
      height: 240
    });
  });

  it("reads WebP VP8X dimensions", async () => {
    const body = new Uint8Array(30);
    writeAscii(body, 0, "RIFF");
    writeAscii(body, 8, "WEBP");
    writeAscii(body, 12, "VP8X");
    writeUInt24LE(body, 24, 1919);
    writeUInt24LE(body, 27, 1079);

    await expect(inspector.inspect({ contentType: "image/webp", body })).resolves.toEqual({
      width: 1920,
      height: 1080
    });
  });

  it("returns an empty object for unsupported image types", async () => {
    await expect(inspector.inspect({ contentType: "image/svg+xml", body: new Uint8Array() })).resolves.toEqual({});
  });
});

function writeUInt16LE(body: Uint8Array, offset: number, value: number): void {
  body[offset] = value & 0xff;
  body[offset + 1] = (value >> 8) & 0xff;
}

function writeUInt24LE(body: Uint8Array, offset: number, value: number): void {
  body[offset] = value & 0xff;
  body[offset + 1] = (value >> 8) & 0xff;
  body[offset + 2] = (value >> 16) & 0xff;
}

function writeUInt32BE(body: Uint8Array, offset: number, value: number): void {
  body[offset] = (value >>> 24) & 0xff;
  body[offset + 1] = (value >>> 16) & 0xff;
  body[offset + 2] = (value >>> 8) & 0xff;
  body[offset + 3] = value & 0xff;
}

function writeAscii(body: Uint8Array, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    body[offset + index] = value.charCodeAt(index);
  }
}
