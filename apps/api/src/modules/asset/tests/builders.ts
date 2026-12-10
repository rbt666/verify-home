export function pngBytes(extraBytes = 0): Uint8Array {
  return withExtraBytes(
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
    extraBytes
  );
}

export function jpegBytes(): Uint8Array {
  return Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
}

export function webpBytes(): Uint8Array {
  return Uint8Array.from([
    0x52,
    0x49,
    0x46,
    0x46,
    0x24,
    0x00,
    0x00,
    0x00,
    0x57,
    0x45,
    0x42,
    0x50
  ]);
}

export function gifBytes(): Uint8Array {
  return Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x00, 0x00]);
}

export function withExtraBytes(prefix: Uint8Array, extraBytes: number): Uint8Array {
  const body = new Uint8Array(prefix.byteLength + extraBytes);
  body.set(prefix);
  return body;
}
