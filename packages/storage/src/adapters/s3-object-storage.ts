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

const AWS_S3_CLIENT_PACKAGE = "@aws-sdk/client-s3";
const AWS_S3_PRESIGNER_PACKAGE = "@aws-sdk/s3-request-presigner";

export interface S3StorageClient {
  send(command: unknown): Promise<Record<string, unknown>>;
}

type S3CommandConstructor = new (input: Record<string, unknown>) => unknown;

export interface S3CompatibleSdk {
  S3Client: new (config: Record<string, unknown>) => S3StorageClient;
  PutObjectCommand: S3CommandConstructor;
  GetObjectCommand: S3CommandConstructor;
  DeleteObjectCommand: S3CommandConstructor;
  HeadObjectCommand: S3CommandConstructor;
  getSignedUrl(
    client: S3StorageClient,
    command: unknown,
    options: { expiresIn: number }
  ): Promise<string>;
}

export interface S3ObjectStorageAdapterOptions {
  bucket: string;
  region?: string;
  endpoint?: string;
  forcePathStyle?: boolean;
  credentials?: {
    accessKeyId: string;
    secretAccessKey: string;
    sessionToken?: string;
  };
  defaultSignedReadUrlExpiresInSeconds?: number;
  client?: S3StorageClient;
  sdk?: S3CompatibleSdk;
  now?: () => Date;
}

interface S3Runtime {
  client: S3StorageClient;
  sdk: S3CompatibleSdk;
}

export class S3ObjectStorageAdapter implements ObjectStoragePort {
  private readonly bucket: string;
  private readonly options: S3ObjectStorageAdapterOptions;
  private readonly now: () => Date;
  private runtimePromise: Promise<S3Runtime> | undefined;

  constructor(options: S3ObjectStorageAdapterOptions) {
    if (options.bucket.trim().length === 0) {
      throw new Error("S3 bucket must not be empty");
    }

    this.bucket = options.bucket;
    this.options = options;
    this.now = options.now ?? (() => new Date());
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    assertUsableObjectKey(input.key);

    const runtime = await this.getRuntime();
    const body = objectBodyToSdkBody(input.body);
    const contentLength = input.contentLength ?? getObjectBodyLength(input.body);
    const commandInput: Record<string, unknown> = {
      Bucket: this.bucket,
      Key: input.key,
      Body: body,
      ContentType: input.contentType
    };

    if (contentLength !== undefined) {
      commandInput.ContentLength = contentLength;
    }
    if (input.metadata !== undefined) {
      commandInput.Metadata = { ...input.metadata };
    }
    if (input.cacheControl !== undefined) {
      commandInput.CacheControl = input.cacheControl;
    }

    const result = await runtime.client.send(
      new runtime.sdk.PutObjectCommand(commandInput)
    );

    const etag = readOptionalString(result, "ETag");
    return {
      key: input.key,
      contentType: input.contentType,
      contentLength: contentLength ?? 0,
      ...(etag !== undefined ? { etag } : {})
    };
  }

  async getSignedReadUrl(input: GetSignedReadUrlInput): Promise<SignedReadUrl> {
    assertUsableObjectKey(input.key);

    const expiresInSeconds =
      input.expiresInSeconds ??
      this.options.defaultSignedReadUrlExpiresInSeconds ??
      900;

    if (!Number.isInteger(expiresInSeconds) || expiresInSeconds <= 0) {
      throw new Error("expiresInSeconds must be a positive integer");
    }

    const runtime = await this.getRuntime();
    const command = new runtime.sdk.GetObjectCommand({
      Bucket: this.bucket,
      Key: input.key
    });
    const url = await runtime.sdk.getSignedUrl(runtime.client, command, {
      expiresIn: expiresInSeconds
    });

    return {
      url,
      expiresAt: new Date(this.now().getTime() + expiresInSeconds * 1000)
    };
  }

  async deleteObject(input: DeleteObjectInput): Promise<void> {
    assertUsableObjectKey(input.key);

    const runtime = await this.getRuntime();
    await runtime.client.send(
      new runtime.sdk.DeleteObjectCommand({
        Bucket: this.bucket,
        Key: input.key
      })
    );
  }

  async headObject(input: HeadObjectInput): Promise<StoredObjectHead | null> {
    assertUsableObjectKey(input.key);

    const runtime = await this.getRuntime();
    try {
      const result = await runtime.client.send(
        new runtime.sdk.HeadObjectCommand({
          Bucket: this.bucket,
          Key: input.key
        })
      );

      const contentType = readOptionalString(result, "ContentType");
      const contentLength = readOptionalNumber(result, "ContentLength");
      const etag = readOptionalString(result, "ETag");
      const lastModified = readOptionalDate(result, "LastModified");
      const metadata = readOptionalStringRecord(result, "Metadata");
      const cacheControl = readOptionalString(result, "CacheControl");

      return {
        key: input.key,
        contentType: contentType ?? "application/octet-stream",
        contentLength: contentLength ?? 0,
        ...(etag !== undefined ? { etag } : {}),
        ...(lastModified !== undefined ? { lastModified } : {}),
        ...(metadata !== undefined ? { metadata } : {}),
        ...(cacheControl !== undefined ? { cacheControl } : {})
      };
    } catch (error) {
      if (isS3NotFoundError(error)) {
        return null;
      }

      throw error;
    }
  }

  private getRuntime(): Promise<S3Runtime> {
    this.runtimePromise ??= this.createRuntime();
    return this.runtimePromise;
  }

  private async createRuntime(): Promise<S3Runtime> {
    const sdk = this.options.sdk ?? (await loadDefaultAwsSdk());
    const client = this.options.client ?? new sdk.S3Client(this.buildClientConfig());

    return { client, sdk };
  }

  private buildClientConfig(): Record<string, unknown> {
    const config: Record<string, unknown> = {
      region: this.options.region ?? "us-east-1"
    };

    if (this.options.endpoint !== undefined) {
      config.endpoint = this.options.endpoint;
    }
    if (this.options.forcePathStyle !== undefined) {
      config.forcePathStyle = this.options.forcePathStyle;
    }
    if (this.options.credentials !== undefined) {
      config.credentials = { ...this.options.credentials };
    }

    return config;
  }
}

async function loadDefaultAwsSdk(): Promise<S3CompatibleSdk> {
  const s3Module = (await import(AWS_S3_CLIENT_PACKAGE)) as Record<string, unknown>;
  const presignerModule = (await import(AWS_S3_PRESIGNER_PACKAGE)) as Record<
    string,
    unknown
  >;

  return {
    S3Client: s3Module.S3Client as S3CompatibleSdk["S3Client"],
    PutObjectCommand:
      s3Module.PutObjectCommand as S3CompatibleSdk["PutObjectCommand"],
    GetObjectCommand:
      s3Module.GetObjectCommand as S3CompatibleSdk["GetObjectCommand"],
    DeleteObjectCommand:
      s3Module.DeleteObjectCommand as S3CompatibleSdk["DeleteObjectCommand"],
    HeadObjectCommand:
      s3Module.HeadObjectCommand as S3CompatibleSdk["HeadObjectCommand"],
    getSignedUrl:
      presignerModule.getSignedUrl as S3CompatibleSdk["getSignedUrl"]
  };
}

function objectBodyToSdkBody(body: ObjectStorageBody): string | Uint8Array {
  if (typeof body === "string") {
    return body;
  }

  if (body instanceof ArrayBuffer) {
    return new Uint8Array(body);
  }

  return body;
}

function getObjectBodyLength(body: ObjectStorageBody): number | undefined {
  if (typeof body === "string") {
    return new TextEncoder().encode(body).byteLength;
  }

  if (body instanceof ArrayBuffer) {
    return body.byteLength;
  }

  return body.byteLength;
}

function assertUsableObjectKey(key: string): void {
  if (typeof key !== "string" || key.trim().length === 0) {
    throw new Error("Object storage key must not be empty");
  }

  if (/[\u0000-\u001f\u007f]/u.test(key)) {
    throw new Error("Object storage key must not contain control characters");
  }
}

function readOptionalString(
  source: Record<string, unknown>,
  key: string
): string | undefined {
  const value = source[key];
  return typeof value === "string" ? value : undefined;
}

function readOptionalNumber(
  source: Record<string, unknown>,
  key: string
): number | undefined {
  const value = source[key];
  return typeof value === "number" ? value : undefined;
}

function readOptionalDate(
  source: Record<string, unknown>,
  key: string
): Date | undefined {
  const value = source[key];
  return value instanceof Date ? value : undefined;
}

function readOptionalStringRecord(
  source: Record<string, unknown>,
  key: string
): Record<string, string> | undefined {
  const value = source[key];
  if (value === undefined || value === null || typeof value !== "object") {
    return undefined;
  }

  const entries = Object.entries(value);
  if (entries.some(([, entryValue]) => typeof entryValue !== "string")) {
    return undefined;
  }

  return Object.fromEntries(entries) as Record<string, string>;
}

function isS3NotFoundError(error: unknown): boolean {
  if (error === null || typeof error !== "object") {
    return false;
  }

  const candidate = error as {
    name?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };

  return (
    candidate.name === "NotFound" ||
    candidate.name === "NoSuchKey" ||
    candidate.$metadata?.httpStatusCode === 404
  );
}
