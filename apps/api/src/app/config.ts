export interface ApiRuntimeConfig {
  readonly port: number;
  readonly host: string;
  readonly publicApiBaseUrl: string;
  readonly publicWebBaseUrl: string;
  readonly corsOrigin: string;
  readonly bootstrapToken?: string;
  readonly allowAnonymousRead: boolean;
  /**
   * 是否信任请求里的 `X-User-Id`。只有 API 前面有会覆盖该头的可信反向代理时才能开启，
   * 否则任何人都可以冒充项目成员。
   */
  readonly trustUserHeader: boolean;
  readonly storage: {
    readonly driver: "local" | "s3";
    readonly bucket: string;
    readonly localDir: string;
    readonly signedUrlExpiresInSeconds: number;
    readonly s3?: {
      readonly endpoint?: string;
      readonly region?: string;
      readonly accessKeyId?: string;
      readonly secretAccessKey?: string;
      readonly forcePathStyle?: boolean;
    };
  };
}

export function readRuntimeConfig(env: NodeJS.ProcessEnv = process.env): ApiRuntimeConfig {
  const port = readInteger(env.PORT, 4000);
  const storageDriver = env.VERIFY_HOME_STORAGE_DRIVER === "s3" ? "s3" : "local";
  const signedUrlExpiresInSeconds = readInteger(
    env.VERIFY_HOME_SIGNED_URL_EXPIRES_SECONDS,
    15 * 60
  );

  return {
    port,
    host: env.HOST ?? "0.0.0.0",
    publicApiBaseUrl: trimTrailingSlash(
      env.VERIFY_HOME_PUBLIC_API_BASE_URL ?? `http://localhost:${port}`
    ),
    publicWebBaseUrl: trimTrailingSlash(
      env.VERIFY_HOME_PUBLIC_WEB_BASE_URL ?? "http://localhost:3001"
    ),
    corsOrigin: env.VERIFY_HOME_CORS_ORIGIN ?? "*",
    ...(env.VERIFY_HOME_BOOTSTRAP_TOKEN ? { bootstrapToken: env.VERIFY_HOME_BOOTSTRAP_TOKEN } : {}),
    allowAnonymousRead: env.VERIFY_HOME_ALLOW_ANONYMOUS_READ === "1",
    trustUserHeader: env.VERIFY_HOME_TRUST_USER_HEADER === "1",
    storage: {
      driver: storageDriver,
      bucket: env.VERIFY_HOME_STORAGE_BUCKET ?? "verify-home-local",
      localDir: env.VERIFY_HOME_STORAGE_DIR ?? "var/storage",
      signedUrlExpiresInSeconds,
      ...(storageDriver === "s3"
        ? {
            s3: {
              ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
              ...(env.S3_REGION ? { region: env.S3_REGION } : {}),
              ...(env.S3_ACCESS_KEY_ID ? { accessKeyId: env.S3_ACCESS_KEY_ID } : {}),
              ...(env.S3_SECRET_ACCESS_KEY ? { secretAccessKey: env.S3_SECRET_ACCESS_KEY } : {}),
              ...(env.S3_FORCE_PATH_STYLE
                ? { forcePathStyle: env.S3_FORCE_PATH_STYLE === "true" }
                : {})
            }
          }
        : {})
    }
  };
}

function readInteger(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim().length === 0) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function trimTrailingSlash(value: string): string {
  return value.trim().replace(/\/+$/u, "");
}
