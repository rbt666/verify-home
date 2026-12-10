import { createHash } from "node:crypto";

import type {
  DeleteObjectInput,
  GetSignedReadUrlInput,
  HeadObjectInput,
  ObjectStorageBody,
  ObjectStoragePort,
  PutObjectInput,
  PutObjectResult,
  SignedReadUrl,
  StoredObjectHead
} from "../ports.js";

export interface FakeObjectStorageAdapterOptions {
  baseUrl?: string;
  now?: () => Date;
}

interface FakeStoredObject {
  body: Uint8Array;
  contentType: string;
  metadata?: Record<string, string>;
  cacheControl?: string;
  etag: string;
  lastModified: Date;
}

export class FakeObjectStorageAdapter implements ObjectStoragePort {
  private readonly objects = new Map<string, FakeStoredObject>();
  private readonly baseUrl: string;
  private readonly now: () => Date;

  constructor(options: FakeObjectStorageAdapterOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "https://fake-storage.local").replace(
      /\/+$/u,
      ""
    );
    this.now = options.now ?? (() => new Date());
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    assertUsableObjectKey(input.key);

    const body = objectBodyToBytes(input.body);
    const etag = createHash("sha256").update(body).digest("hex");
    const metadata = input.metadata ? { ...input.metadata } : undefined;
    const cacheControl = input.cacheControl;

    this.objects.set(input.key, {
      body,
      contentType: input.contentType,
      ...(metadata !== undefined ? { metadata } : {}),
      ...(cacheControl !== undefined ? { cacheControl } : {}),
      etag,
      lastModified: this.now()
    });

    return {
      key: input.key,
      contentType: input.contentType,
      contentLength: body.byteLength,
      etag
    };
  }

  async getSignedReadUrl(input: GetSignedReadUrlInput): Promise<SignedReadUrl> {
    assertUsableObjectKey(input.key);

    const expiresInSeconds = input.expiresInSeconds ?? 900;
    if (!Number.isInteger(expiresInSeconds) || expiresInSeconds <= 0) {
      throw new Error("expiresInSeconds must be a positive integer");
    }

    const expiresAt = new Date(this.now().getTime() + expiresInSeconds * 1000);
    const encodedKey = input.key.split("/").map(encodeURIComponent).join("/");
    const expires = Math.floor(expiresAt.getTime() / 1000);

    return {
      url: `${this.baseUrl}/${encodedKey}?expires=${expires}`,
      expiresAt
    };
  }

  async deleteObject(input: DeleteObjectInput): Promise<void> {
    assertUsableObjectKey(input.key);
    this.objects.delete(input.key);
  }

  async headObject(input: HeadObjectInput): Promise<StoredObjectHead | null> {
    assertUsableObjectKey(input.key);

    const object = this.objects.get(input.key);
    if (object === undefined) {
      return null;
    }

    return {
      key: input.key,
      contentType: object.contentType,
      contentLength: object.body.byteLength,
      etag: object.etag,
      lastModified: new Date(object.lastModified),
      ...(object.metadata !== undefined ? { metadata: { ...object.metadata } } : {}),
      ...(object.cacheControl !== undefined
        ? { cacheControl: object.cacheControl }
        : {})
    };
  }
}

function objectBodyToBytes(body: ObjectStorageBody): Uint8Array {
  if (typeof body === "string") {
    return new TextEncoder().encode(body);
  }

  if (body instanceof ArrayBuffer) {
    return new Uint8Array(body.slice(0));
  }

  return new Uint8Array(body);
}

function assertUsableObjectKey(key: string): void {
  if (typeof key !== "string" || key.trim().length === 0) {
    throw new Error("Object storage key must not be empty");
  }

  if (/[\u0000-\u001f\u007f]/u.test(key)) {
    throw new Error("Object storage key must not contain control characters");
  }
}
