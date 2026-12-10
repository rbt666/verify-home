import { createApiClient, getApiBaseUrl } from "../../lib/api-client/client";

/** 新建 token 时服务端返回的接入信息，token 之后无法再次读取。 */
export interface AgentAccess {
  readonly project: { readonly slug: string; readonly name: string };
  readonly apiToken: string;
  readonly apiBaseUrl: string;
  readonly webBaseUrl: string;
}

export interface ApiTokenSummary {
  readonly id: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly createdAt: string;
  readonly lastUsedAt: string | null;
}

const client = () => createApiClient({ baseUrl: getApiBaseUrl() });
const tokensPath = (slug: string) => `/api/v1/projects/${encodeURIComponent(slug)}/api-tokens`;

export const listTokens = async (slug: string) =>
  (await client().get<{ data: ApiTokenSummary[] }>(tokensPath(slug))).data;
export const createToken = (slug: string, name: string) =>
  client().post<AgentAccess>(tokensPath(slug), { name });
export const revokeToken = (slug: string, id: string) =>
  client().request<void>(`${tokensPath(slug)}/${encodeURIComponent(id)}`, { method: "DELETE" });
export const createProject = (name: string, slug: string) =>
  client().post<AgentAccess>("/api/v1/projects", { name, slug });

/** 一段可以直接粘贴到终端的命令：写入凭据文件，再从本服务安装 Skill。 */
export function buildInstallCommand(access: AgentAccess): string {
  const { project, apiBaseUrl, apiToken, webBaseUrl } = access;
  return [
    "mkdir -p ~/.config/verify-home",
    `(umask 077; cat > ~/.config/verify-home/${project.slug}.env) <<'EOF'`,
    `VERIFY_HOME_API_BASE_URL=${apiBaseUrl}`,
    `VERIFY_HOME_API_TOKEN=${apiToken}`,
    "EOF",
    `curl -fsSL '${webBaseUrl}/agent/install.sh' | sh -s -- '${webBaseUrl}' ${project.slug}`
  ].join("\n");
}
