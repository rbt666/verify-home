import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";

import { describe, expect, it } from "vitest";

import { parseMultipartRequest } from "./multipart.js";

const BOUNDARY = "----verifyhomeboundary";

describe("parseMultipartRequest", () => {
  it("round-trips a small field intact", async () => {
    const parsed = await parseMultipartRequest(fieldRequest({ metadata: '{"a":1}' }));

    expect(parsed.fields.get("metadata")).toBe('{"a":1}');
    expect(parsed.files).toEqual([]);
  });

  it("accepts a multi-megabyte field under the default limit", async () => {
    // Busboy 的默认 fieldSize 是 1 MiB，超过就静默截断；默认上限必须明显高于它。
    const value = "a".repeat(2 * 1024 * 1024);

    const parsed = await parseMultipartRequest(fieldRequest({ metadata: value }));

    expect(parsed.fields.get("metadata")).toBe(value);
  });

  it("accepts a field just under an explicit limit", async () => {
    const value = "b".repeat(127);

    const parsed = await parseMultipartRequest(fieldRequest({ metadata: value }), {
      fieldSize: 128
    });

    expect(parsed.fields.get("metadata")).toBe(value);
  });

  it("rejects a truncated field as 413 instead of passing the truncated value along", async () => {
    await expect(
      parseMultipartRequest(fieldRequest({ metadata: "c".repeat(200) }), { fieldSize: 64 })
    ).rejects.toMatchObject({
      name: "HttpError",
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      message: "Field metadata exceeds multipart field size limit"
    });
  });
});

function fieldRequest(fields: Readonly<Record<string, string>>): IncomingMessage {
  const chunks = Object.entries(fields).map(([name, value]) =>
    Buffer.from(
      `--${BOUNDARY}\r\n` +
        `Content-Disposition: form-data; name="${name}"\r\n` +
        `\r\n` +
        `${value}\r\n`,
      "utf8"
    )
  );
  chunks.push(Buffer.from(`--${BOUNDARY}--\r\n`, "utf8"));

  const stream = Readable.from([Buffer.concat(chunks)]);
  Object.defineProperty(stream, "headers", {
    value: { "content-type": `multipart/form-data; boundary=${BOUNDARY}` }
  });

  return stream as unknown as IncomingMessage;
}
