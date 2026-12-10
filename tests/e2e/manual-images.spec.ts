import { expect, test } from "@playwright/test";

test("standalone image upload returns a readable original without a checklist", async ({ request }) => {
  const headers = { "x-user-id": "test-user" };
  const buffer = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/O8AAAAASUVORK5CYII=", "base64");
  const multipart = { file: { name: "clipboard.png", mimeType: "image/png", buffer } };
  expect((await request.post("/api/v1/images", { multipart })).status()).toBe(401);
  const uploaded = await request.post("/api/v1/images", { headers, multipart });
  expect(uploaded.status()).toBe(201);
  const { url } = await uploaded.json();
  expect((await request.get(url + "/download-link")).status()).toBe(401);
  const link = await request.get(url + "/download-link", { headers });
  expect(link.status()).toBe(200);
  const download = await link.json();
  expect(new URL(download.url).pathname).toMatch(/^\/api\/v1\/storage\/manual-images\//);
  expect(new URL(download.url).searchParams.has("expires")).toBe(true);
  const anonymous = await request.get(download.url, { maxRedirects: 0 });
  expect(anonymous.status()).toBe(200);
  expect(await anonymous.body()).toEqual(buffer);
  const forged = new URL(download.url);
  forged.searchParams.set("expires", "9999999999");
  expect((await request.get(forged.toString())).status()).toBe(403);
  const original = await request.get(url, { headers });
  expect(original.status()).toBe(200);
  expect(await original.body()).toEqual(buffer);
});

test("archive and video uploads preserve bytes and canonical media types", async ({ request }) => {
  const headers = { "x-user-id": "test-user" };
  for (const [name, mime, buffer] of [
    ["empty.zip", "application/zip", Buffer.concat([Buffer.from("504b0506", "hex"), Buffer.alloc(18)])],
    ["clip.mp4", "video/mp4", Buffer.from("000000146674797069736f6d0000000069736f6d", "hex")]
  ] as const) {
    const result = await request.post("/api/v1/images", { headers, multipart: { file: { name, mimeType: "application/octet-stream", buffer } } });
    expect(result.status()).toBe(201);
    const { url } = await result.json();
    const link = await request.get(url + "/download-link", { headers });
    const original = await request.get((await link.json()).url);
    expect(original.headers()["content-type"]).toBe(mime);
    expect(await original.body()).toEqual(buffer);
  }
  const invalid = await request.post("/api/v1/images", { headers, multipart: { file: { name: "invalid.zip", mimeType: "application/zip", buffer: Buffer.from("plain text") } } });
  expect(invalid.status()).toBe(415);
});
