import type {
  ImageInfo,
  ImageInspector,
  InspectImageInput
} from "../modules/asset/ports/image-inspector.js";

export class BasicImageInspector implements ImageInspector {
  async inspect(input: InspectImageInput): Promise<ImageInfo> {
    if (input.contentType === "image/png") {
      return readPngDimensions(input.body);
    }
    if (input.contentType === "image/jpeg" || input.contentType === "image/jpg") {
      return readJpegDimensions(input.body);
    }
    if (input.contentType === "image/gif") {
      return readGifDimensions(input.body);
    }
    if (input.contentType === "image/webp") {
      return readWebpDimensions(input.body);
    }
    return {};
  }
}

function readPngDimensions(body: Uint8Array): ImageInfo {
  if (body.byteLength < 24) {
    return {};
  }
  return {
    width: readUInt32BE(body, 16),
    height: readUInt32BE(body, 20)
  };
}

function readJpegDimensions(body: Uint8Array): ImageInfo {
  let offset = 2;
  while (offset + 9 < body.byteLength) {
    if (body[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = body[offset + 1];
    const length = readUInt16BE(body, offset + 2);
    const isStartOfFrame =
      marker !== undefined &&
      ((marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf));

    if (isStartOfFrame && offset + 8 < body.byteLength) {
      return {
        height: readUInt16BE(body, offset + 5),
        width: readUInt16BE(body, offset + 7)
      };
    }

    offset += Math.max(length + 2, 2);
  }
  return {};
}

function readGifDimensions(body: Uint8Array): ImageInfo {
  if (body.byteLength < 10) {
    return {};
  }
  return {
    width: readUInt16LE(body, 6),
    height: readUInt16LE(body, 8)
  };
}

function readWebpDimensions(body: Uint8Array): ImageInfo {
  if (body.byteLength < 30 || asciiAt(body, 0, 4) !== "RIFF" || asciiAt(body, 8, 4) !== "WEBP") {
    return {};
  }

  const chunk = asciiAt(body, 12, 4);
  if (chunk === "VP8X") {
    return {
      width: readUInt24LE(body, 24) + 1,
      height: readUInt24LE(body, 27) + 1
    };
  }
  return {};
}

function readUInt16BE(body: Uint8Array, offset: number): number {
  return ((body[offset] ?? 0) << 8) | (body[offset + 1] ?? 0);
}

function readUInt16LE(body: Uint8Array, offset: number): number {
  return (body[offset] ?? 0) | ((body[offset + 1] ?? 0) << 8);
}

function readUInt24LE(body: Uint8Array, offset: number): number {
  return (body[offset] ?? 0) | ((body[offset + 1] ?? 0) << 8) | ((body[offset + 2] ?? 0) << 16);
}

function readUInt32BE(body: Uint8Array, offset: number): number {
  return (
    (body[offset] ?? 0) * 0x1000000 +
    ((body[offset + 1] ?? 0) << 16) +
    ((body[offset + 2] ?? 0) << 8) +
    (body[offset + 3] ?? 0)
  );
}

function asciiAt(body: Uint8Array, start: number, length: number): string {
  if (body.byteLength < start + length) {
    return "";
  }
  return String.fromCharCode(...body.subarray(start, start + length));
}
