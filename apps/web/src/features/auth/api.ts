import { createApiClient, getApiBaseUrl } from "../../lib/api-client/client";
import type { AgentAccess } from "../agent-access/api";

export interface AuthSession {
  readonly setupRequired: boolean;
  /** false 表示身份由前置代理负责，内置登录已停用。 */
  readonly managed: boolean;
  readonly user: { readonly id: string; readonly email: string; readonly displayName: string } | null;
}

export interface SetupInput {
  readonly code: string;
  readonly email: string;
  readonly password: string;
  readonly projectName: string;
  readonly projectSlug: string;
}

const client = () => createApiClient({ baseUrl: getApiBaseUrl() });

export const getSession = () => client().get<AuthSession>("/api/v1/auth/session");
export const login = (email: string, password: string) =>
  client().post<void>("/api/v1/auth/login", { email, password });
export const logout = () => client().post<void>("/api/v1/auth/logout");
export const completeSetup = (input: SetupInput) =>
  client().post<AgentAccess>("/api/v1/auth/setup", input);

/** 只允许跳回本站路径，防止登录页被用来跳转到外部网站。 */
export function safeNextPath(next: string | null, origin: string): string {
  if (next === null || !next.startsWith("/")) {
    return "/";
  }
  try {
    const url = new URL(next, origin);
    // `/.//evil.example` 规范化后会变成 `//evil.example`，也要挡住。
    return url.origin === origin && !url.pathname.startsWith("//")
      ? url.pathname + url.search + url.hash
      : "/";
  } catch {
    return "/";
  }
}
