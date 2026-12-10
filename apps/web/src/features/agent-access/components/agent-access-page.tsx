"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { PageHeader } from "../../../components/layout/page-header";
import { isApiError, isForbiddenError, toDisplayError } from "../../../lib/api-client/errors";
import { formatDateTime } from "../../../lib/date";
import { useProjectList } from "../../project/hooks/use-project-list";
import {
  createProject,
  createToken,
  listTokens,
  revokeToken,
  type AgentAccess,
  type ApiTokenSummary
} from "../api";
import { AgentInstallCommand } from "./agent-install-command";
import { useT } from "../../../lib/i18n";

export function AgentAccessPage() {
  const t = useT();
  const projects = useProjectList();

  return (
    <main className="page-frame">
      <PageHeader title={t("Agent 接入", "Agent access")} description={t("每个项目有自己的 token。丢失或泄露时，作废旧的再新建一个。", "Each project has its own tokens. If one is lost or leaked, revoke it and create a new one.")} />
      {projects.status === "idle" || projects.status === "loading" ? <LoadingState message={t("正在加载项目", "Loading projects")} /> : null}
      {projects.status === "error" ? <ErrorState error={projects.error} /> : null}
      {projects.status === "success" ? (
        <>
          {projects.data.data.map((project) => (
            <ProjectTokens key={project.id} slug={project.slug} name={project.name} />
          ))}
          <NewProject />
        </>
      ) : null}
    </main>
  );
}

function ProjectTokens({ slug, name }: { readonly slug: string; readonly name: string }) {
  const t = useT();
  const [tokens, setTokens] = useState<readonly ApiTokenSummary[]>();
  const [loadError, setLoadError] = useState<unknown>();
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const [access, setAccess] = useState<AgentAccess>();

  const reload = useCallback(async () => {
    try {
      setTokens(await listTokens(slug));
      setLoadError(undefined);
    } catch (error) {
      setLoadError(error);
    }
  }, [slug]);

  useEffect(() => void reload(), [reload]);

  async function run(action: () => Promise<void>) {
    setWorking(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(t(`操作失败：${toDisplayError(error).message}`, `That did not work: ${toDisplayError(error).message}`));
    }
    await reload();
    setWorking(false);
  }

  return (
    <section className="surface panel stack" aria-label={name}>
      <h2 className="section-title">{name} <small className="muted">{slug}</small></h2>
      {loadError !== undefined ? (
        <p className="muted">
          {isForbiddenError(loadError) ? t("只有项目所有者可以管理 token。", "Only the project owner can manage tokens.") : t(`加载失败：${toDisplayError(loadError).message}`, `Could not load: ${toDisplayError(loadError).message}`)}
        </p>
      ) : (
        <>
          {tokens?.length === 0 ? <p className="muted">{t("还没有可用的 token。", "No active tokens.")}</p> : null}
          <ul className="token-list">
            {tokens?.map((token) => (
              <li key={token.id}>
                <span>
                  <strong>{token.name}</strong>
                  <small className="muted">
                    {token.tokenPrefix}… · {token.lastUsedAt ? t(`最近使用 ${formatDateTime(token.lastUsedAt)}`, `last used ${formatDateTime(token.lastUsedAt)}`) : t("从未使用", "never used")}
                  </small>
                </span>
                <button className="button" type="button" disabled={working} aria-label={t(`作废 ${token.name}`, `Revoke ${token.name}`)}
                  onClick={() => {
                    if (window.confirm(t(`作废“${token.name}”？使用它的 Agent 会立即无法访问。`, `Revoke "${token.name}"? Agents using it lose access immediately.`))) {
                      void run(() => revokeToken(slug, token.id));
                    }
                  }}>
                  {t("作废", "Revoke")}
                </button>
              </li>
            ))}
          </ul>
          {access ? <AgentInstallCommand access={access} /> : null}
          <form className="inline-form" onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            void run(async () => {
              setAccess(await createToken(slug, String(new FormData(form).get("name"))));
              form.reset();
            });
          }}>
            <input name="name" aria-label={t(`${name} 新 token 名称`, `New token name for ${name}`)} placeholder={t("用在哪里，例如：公司电脑", "Where it is used, e.g. work laptop")} maxLength={160} required />
            <button className="button" type="submit" disabled={working}>{t("新建 token", "New token")}</button>
          </form>
        </>
      )}
      {message ? <p className="auth-error" role="alert">{message}</p> : null}
    </section>
  );
}

function NewProject() {
  const t = useT();
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [access, setAccess] = useState<AgentAccess>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setWorking(true);
    setError("");
    try {
      setAccess(await createProject(String(form.get("projectName")), String(form.get("projectSlug"))));
    } catch (failure) {
      setError(
        isApiError(failure) && failure.status === 409
          ? t("这个项目标识已被使用。", "This project ID is taken.")
          : t(`创建失败：${toDisplayError(failure).message}`, `Could not create: ${toDisplayError(failure).message}`)
      );
    }
    setWorking(false);
  }

  return (
    <section className="surface panel stack" aria-label={t("新建项目", "New project")}>
      <h2 className="section-title">{t("新建项目", "New project")}</h2>
      {access ? (
        <>
          <AgentInstallCommand access={access} />
          <div><button className="button" type="button" onClick={() => window.location.reload()}>{t("我已保存，完成", "I've saved it, done")}</button></div>
        </>
      ) : (
        <form className="inline-form" onSubmit={submit}>
          <input name="projectName" aria-label={t("新项目名称", "New project name")} placeholder={t("项目名称", "Project name")} maxLength={160} required />
          <input name="projectSlug" aria-label={t("新项目标识", "New project ID")} placeholder={t("标识，例如 my-app", "ID, e.g. my-app")} maxLength={80}
            pattern="[a-z0-9]([a-z0-9\-]*[a-z0-9])?" title={t("小写字母、数字和连字符", "Lowercase letters, digits and hyphens")} required />
          <button className="button" type="submit" disabled={working}>{t("创建", "Create")}</button>
        </form>
      )}
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
    </section>
  );
}
