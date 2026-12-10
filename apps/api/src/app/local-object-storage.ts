import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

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
} from "@verify-home/storage";

export interface LocalStoredObject {
  readonly body: Uint8Array;
  readonly contentType: string;
  readonly contentLength: number;
  readonly lastModified: Date;
}

interface LocalObjectMetadata {
  readonly contentType: string;
  readonly metadata?: Record<string, string>;
  readonly cacheControl?: string;
  readonly etag: string;
}

export class LocalObjectStorageAdapter implements ObjectStoragePort {
  private readonly rootDir: string;
  private readonly publicApiBaseUrl: string;
  private readonly now: () => Date;
  /** 每次启动重新生成：链接本来就只有几分钟有效期，重启后失效即可，不需要多配一个密钥。 */
  private readonly signingKey = randomBytes(32);

  constructor(options: { readonly rootDir: string; readonly publicApiBaseUrl: string; readonly now?: () => Date }) {
    this.rootDir = path.resolve(options.rootDir);
    this.publicApiBaseUrl = options.publicApiBaseUrl.replace(/\/+$/u, "");
    this.now = options.now ?? (() => new Date());
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const objectPath = this.resolveObjectPath(input.key);
    const body = objectBodyToBytes(input.body);
    const etag = createHash("sha256").update(body).digest("hex");
    await mkdir(path.dirname(objectPath), { recursive: true });
    await writeFile(objectPath, body);
    await writeFile(
      this.metadataPath(objectPath),
      JSON.stringify(
        {
          contentType: input.contentType,
          ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
          ...(input.cacheControl !== undefined ? { cacheControl: input.cacheControl } : {}),
          etag
        } satisfies LocalObjectMetadata,
        null,
        2
      )
    );

    return {
      key: input.key,
      contentType: input.contentType,
      contentLength: body.byteLength,
      etag
    };
  }

  async getSignedReadUrl(input: GetSignedReadUrlInput): Promise<SignedReadUrl> {
    const expiresInSeconds = input.expiresInSeconds ?? 900;
    const expiresAt = new Date(this.now().getTime() + expiresInSeconds * 1000);
    const expires = String(Math.floor(expiresAt.getTime() / 1000));
    return {
      url: `${this.publicApiBaseUrl}/api/v1/storage/${encodeStorageKey(input.key)}?expires=${expires}&signature=${this.sign(input.key, expires)}`,
      expiresAt
    };
  }

  verifySignedRead(key: string, expires: string | null, signature: string | null): "valid" | "invalid" | "expired" {
    if (expires === null || signature === null || !/^\d+$/u.test(expires)) {
      return "invalid";
    }
    const expected = Buffer.from(this.sign(key, expires));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      return "invalid";
    }
    return this.now().getTime() > Number(expires) * 1000 ? "expired" : "valid";
  }

  private sign(key: string, expires: string): string {
    return createHmac("sha256", this.signingKey).update(`${expires}\n${key}`).digest("base64url");
  }

  async deleteObject(input: DeleteObjectInput): Promise<void> {
    const objectPath = this.resolveObjectPath(input.key);
    await rm(objectPath, { force: true });
    await rm(this.metadataPath(objectPath), { force: true });
  }

  async headObject(input: HeadObjectInput): Promise<StoredObjectHead | null> {
    const objectPath = this.resolveObjectPath(input.key);
    try {
      const [stats, metadata] = await Promise.all([stat(objectPath), this.readMetadata(objectPath)]);
      return {
        key: input.key,
        contentType: metadata.contentType,
        contentLength: stats.size,
        etag: metadata.etag,
        lastModified: stats.mtime,
        ...(metadata.metadata !== undefined ? { metadata: metadata.metadata } : {}),
        ...(metadata.cacheControl !== undefined ? { cacheControl: metadata.cacheControl } : {})
      };
    } catch {
      return null;
    }
  }

  async readObject(key: string): Promise<LocalStoredObject | null> {
    const objectPath = this.resolveObjectPath(key);
    try {
      const [body, stats, metadata] = await Promise.all([
        readFile(objectPath),
        stat(objectPath),
        this.readMetadata(objectPath)
      ]);
      return {
        body: new Uint8Array(body),
        contentType: metadata.contentType,
        contentLength: stats.size,
        lastModified: stats.mtime
      };
    } catch {
      return null;
    }
  }

  private async readMetadata(objectPath: string): Promise<LocalObjectMetadata> {
    const raw = await readFile(this.metadataPath(objectPath), "utf8");
    return JSON.parse(raw) as LocalObjectMetadata;
  }

  private metadataPath(objectPath: string): string {
    return `${objectPath}.meta.json`;
  }

  private resolveObjectPath(key: string): string {
    assertStorageKey(key);
    const resolved = path.resolve(this.rootDir, key);
    if (resolved !== this.rootDir && !resolved.startsWith(`${this.rootDir}${path.sep}`)) {
      throw new Error("Object storage key escapes local storage root");
    }
    return resolved;
  }
}

export function encodeStorageKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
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

function assertStorageKey(key: string): void {
  if (key.trim().length === 0 || key.includes("\0")) {
    throw new Error("Invalid object storage key");
  }
}
