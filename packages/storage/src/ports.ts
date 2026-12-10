export type ObjectStorageBody = string | Uint8Array | ArrayBuffer;

export interface PutObjectInput {
  key: string;
  body: ObjectStorageBody;
  contentType: string;
  contentLength?: number;
  metadata?: Record<string, string>;
  cacheControl?: string;
}

export interface PutObjectResult {
  key: string;
  contentType: string;
  contentLength: number;
  etag?: string;
}

export interface GetSignedReadUrlInput {
  key: string;
  expiresInSeconds?: number;
}

export interface SignedReadUrl {
  url: string;
  expiresAt: Date;
}

export interface DeleteObjectInput {
  key: string;
}

export interface HeadObjectInput {
  key: string;
}

export interface StoredObjectHead {
  key: string;
  contentType: string;
  contentLength: number;
  etag?: string;
  lastModified?: Date;
  metadata?: Record<string, string>;
  cacheControl?: string;
}

export interface ObjectStoragePort {
  putObject(input: PutObjectInput): Promise<PutObjectResult>;
  getSignedReadUrl(input: GetSignedReadUrlInput): Promise<SignedReadUrl>;
  deleteObject(input: DeleteObjectInput): Promise<void>;
  headObject(input: HeadObjectInput): Promise<StoredObjectHead | null>;
}
