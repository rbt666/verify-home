import { describe, expect, it } from "vitest";

import { AssetErrorCode } from "../../domain/errors.js";
import { ScreenshotFilePolicy } from "../../domain/screenshot-file-policy.js";
import { gifBytes, jpegBytes, pngBytes, webpBytes } from "../builders.js";

describe("ScreenshotFilePolicy", () => {
  it("accepts supported image content types with matching magic bytes", () => {
    const policy = new ScreenshotFilePolicy();

    expect(
      policy.validate({
        contentType: "Image/PNG; charset=binary",
        body: pngBytes()
      })
    ).toMatchObject({
      contentType: "image/png",
      byteSize: pngBytes().byteLength,
      extension: "png"
    });

    expect(
      policy.validate({
        contentType: "image/jpeg",
        body: jpegBytes()
      }).extension
    ).toBe("jpg");

    expect(
      policy.validate({
        contentType: "image/webp",
        body: webpBytes()
      }).extension
    ).toBe("webp");

    expect(
      policy.validate({
        contentType: "image/gif",
        body: gifBytes()
      }).extension
    ).toBe("gif");
  });

  it("rejects unsupported content types", () => {
    const policy = new ScreenshotFilePolicy();

    expect(() =>
      policy.validate({
        contentType: "image/svg+xml",
        body: pngBytes()
      })
    ).toThrowError(
      expect.objectContaining({
        code: AssetErrorCode.UnsupportedMediaType
      })
    );
  });

  it("rejects declared content type when magic bytes do not match", () => {
    const policy = new ScreenshotFilePolicy();

    expect(() =>
      policy.validate({
        contentType: "image/png",
        body: jpegBytes()
      })
    ).toThrowError(
      expect.objectContaining({
        code: AssetErrorCode.ValidationError,
        details: [
          expect.objectContaining({
            code: "magic_bytes_mismatch"
          })
        ]
      })
    );
  });

  it("rejects files over the configured size limit", () => {
    const policy = new ScreenshotFilePolicy({ maxBytes: 8 });

    expect(() =>
      policy.validate({
        contentType: "image/png",
        body: pngBytes()
      })
    ).toThrowError(
      expect.objectContaining({
        code: AssetErrorCode.PayloadTooLarge
      })
    );
  });
});
