import { ApiError, parseApiError } from "./errors";
import { generateRequestId as defaultGenerateRequestId } from "./request-id";
import { ApiErrorCode } from "@verify-home/shared";
import { translate } from "../locale";

/** 可注入的 fetch，测试里替换为 fake 以断言请求头/模式。 */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * 访问模式：
 * - session：登录用户，走 Cookie 会话（credentials: include）。
 * - share：分享页只读访问，用分享 token 走 `X-Share-Token` 头，不带 Cookie。
 */
export type ApiAccess =
  | { readonly mode: "session" }
  | { readonly mode: "share"; readonly shareToken: string };

/** 结构化响应解析器（zod schema 天然满足），用于按需做契约校验。 */
export interface ResponseParser<T> {
  parse(data: unknown): T;
}

export interface ApiClientConfig {
  baseUrl: string;
  access?: ApiAccess;
  fetchImpl?: FetchLike;
  generateRequestId?: () => string;
}

export interface RequestOptions<T = unknown> {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  schema?: ResponseParser<T>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

const defaultFetch: FetchLike = (input, init) => globalThis.fetch(input, init);

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly access: ApiAccess;
  private readonly fetchImpl: FetchLike;
  private readonly generateRequestId: () => string;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl;
    this.access = config.access ?? { mode: "session" };
    this.fetchImpl = config.fetchImpl ?? defaultFetch;
    this.generateRequestId = config.generateRequestId ?? defaultGenerateRequestId;
  }

  /** 派生一个共享同一 baseUrl / fetch 的分享模式 client。 */
  withAccess(access: ApiAccess): ApiClient {
    return new ApiClient({
      baseUrl: this.baseUrl,
      access,
      fetchImpl: this.fetchImpl,
      generateRequestId: this.generateRequestId
    });
  }

  get access_mode(): ApiAccess["mode"] {
    return this.access.mode;
  }

  private buildUrl(path: string, query?: RequestOptions["query"]): string {
    const base = this.baseUrl.replace(/\/+$/, "");
    const rel = path.startsWith("/") ? path : `/${path}`;
    let url = `${base}${rel}`;
    if (query) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) {
          params.append(key, String(value));
        }
      }
      const qs = params.toString();
      if (qs) {
        url += `?${qs}`;
      }
    }
    return url;
  }

  async request<T = unknown>(path: string, options: RequestOptions<T> = {}): Promise<T> {
    const requestId = this.generateRequestId();
    const url = this.buildUrl(path, options.query);

    const headers: Record<string, string> = {
      Accept: "application/json",
      "X-Request-Id": requestId,
      ...options.headers
    };

    const init: RequestInit = {
      method: options.method ?? "GET",
      headers
    };

    if (options.body !== undefined) {
      if (options.body instanceof FormData) {
        // multipart 的 boundary 只能由 fetch 生成，调用方传入的 Content-Type 一律丢弃。
        for (const name of Object.keys(headers)) {
          if (name.toLowerCase() === "content-type") {
            delete headers[name];
          }
        }
        init.body = options.body;
      } else {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(options.body);
      }
    }
    if (options.signal) {
      init.signal = options.signal;
    }

    if (this.access.mode === "share") {
      headers["X-Share-Token"] = this.access.shareToken;
      init.credentials = "omit";
    } else {
      init.credentials = "include";
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url, init);
    } catch {
      throw new ApiError({
        code: ApiErrorCode.InternalError,
        message: translate("网络请求失败", "Network request failed"),
        status: 0,
        requestId
      });
    }

    const responseRequestId = response.headers.get("x-request-id") ?? requestId;

    if (!response.ok) {
      const body = await readJson(response);
      throw parseApiError({ status: response.status, body, requestId: responseRequestId });
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const data = await readJson(response);
    if (options.schema) {
      try {
        return options.schema.parse(data);
      } catch {
        throw new ApiError({
          code: ApiErrorCode.InternalError,
          message: translate("响应数据与约定格式不一致", "The response has an unexpected format"),
          status: response.status,
          requestId: responseRequestId
        });
      }
    }
    return data as T;
  }

  get<T = unknown>(path: string, options?: Omit<RequestOptions<T>, "method" | "body">): Promise<T> {
    return this.request<T>(path, { ...options, method: "GET" });
  }

  post<T = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions<T>, "method" | "body">
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "POST", body });
  }
}

export function createApiClient(config: ApiClientConfig): ApiClient {
  return new ApiClient(config);
}

export function createShareApiClient(
  baseUrl: string,
  shareToken: string,
  overrides?: Pick<ApiClientConfig, "fetchImpl" | "generateRequestId">
): ApiClient {
  return new ApiClient({ baseUrl, access: { mode: "share", shareToken }, ...overrides });
}

/** 登录页地址，登录后跳回当前页面。 */
export function getLoginUrl(): string {
  if (typeof window === "undefined") {
    return "/login";
  }
  return `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
}

/** 读取 API 基础地址（默认同源；各功能请求包含完整的 `/api/v1` 路径）。 */
export function getApiBaseUrl(): string {
  const fromEnv =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_API_BASE_URL : undefined;
  return fromEnv && fromEnv.length > 0 ? fromEnv : "";
}
