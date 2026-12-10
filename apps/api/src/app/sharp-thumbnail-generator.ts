import sharp from "sharp";

import type {
  GenerateThumbnailInput,
  GeneratedThumbnail,
  ThumbnailGenerator
} from "../modules/asset/ports/thumbnail-generator.js";

const SUPPORTED_CONTENT_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);
const MAX_DIMENSION = 1600;
const WEBP_QUALITY = 75;

export class SharpThumbnailGenerator implements ThumbnailGenerator {
  async generate(input: GenerateThumbnailInput): Promise<GeneratedThumbnail | null> {
    if (!SUPPORTED_CONTENT_TYPES.has(input.contentType)) {
      return null;
    }

    try {
      const body = await sharp(input.body)
        .rotate()
        .resize({
          width: MAX_DIMENSION,
          height: MAX_DIMENSION,
          fit: "inside",
          withoutEnlargement: true
        })
        .webp({ quality: WEBP_QUALITY })
        .toBuffer();

      return {
        body: new Uint8Array(body),
        contentType: "image/webp",
        byteSize: body.byteLength
      };
    } catch (error) {
      console.error("Failed to generate screenshot thumbnail", error);
      return null;
    }
  }
}
