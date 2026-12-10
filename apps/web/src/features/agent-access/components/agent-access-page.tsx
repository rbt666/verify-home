"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { PageHeader } from "../../../components/layout/page-header";
import { isApiError, isForbiddenError, toDisplayError } from "../../../lib/api-client/errors";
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

export function AgentAccessPage() {
  const projects = useProjectList();

  return (
    <main className="page-frame">
      <PageHeader title="Agent 接入" description="每个项目有自己的 token。丢失或泄露时，作废旧的再新建一个。" />
      {projects.status === "idle" || projects.status === "loading" ? <LoadingState message="正在加载项目" /> : null}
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
      setMessage(`操作失败：${toDisplayError(error).message}`);
    }
    await reload();
    setWorking(false);
  }

  return (
    <section className="surface panel stack" aria-label={name}>
      <h2 className="section-title">{name} <small className="muted">{slug}</small></h2>
      {loadError !== undefined ? (
        <p className="muted">
          {isForbiddenError(loadError) ? "只有项目所有者可以管理 token。" : `加载失败：${toDisplayError(loadError).message}`}
        </p>
      ) : (
        <>
          {tokens?.length === 0 ? <p className="muted">还没有可用的 token。</p> : null}
          <ul className="token-list">
            {tokens?.map((token) => (
              <li key={token.id}>
                <span>
                  <strong>{token.name}</strong>
                  <small className="muted">
                    {token.tokenPrefix}… · {token.lastUsedAt ? `最近使用 ${new Date(token.lastUsedAt).toLocaleString()}` : "从未使用"}
                  </small>
                </span>
                <button className="button" type="button" disabled={working} aria-label={`作废 ${token.name}`}
                  onClick={() => {
                    if (window.confirm(`作废“${token.name}”？使用它的 Agent 会立即无法访问。`)) {
                      void run(() => revokeToken(slug, token.id));
                    }
                  }}>
                  作废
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
            <input name="name" aria-label={`${name} 新 token 名称`} placeholder="用在哪里，例如：公司电脑" maxLength={160} required />
            <button className="button" type="submit" disabled={working}>新建 token</button>
          </form>
        </>
      )}
      {message ? <p className="auth-error" role="alert">{message}</p> : null}
    </section>
  );
}

function NewProject() {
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
          ? "这个项目标识已被使用。"
          : `创建失败：${toDisplayError(failure).message}`
      );
    }
    setWorking(false);
  }

  return (
    <section className="surface panel stack" aria-label="新建项目">
      <h2 className="section-title">新建项目</h2>
      {access ? (
        <>
          <AgentInstallCommand access={access} />
          <div><button className="button" type="button" onClick={() => window.location.reload()}>我已保存，完成</button></div>
        </>
      ) : (
        <form className="inline-form" onSubmit={submit}>
          <input name="projectName" aria-label="新项目名称" placeholder="项目名称" maxLength={160} required />
          <input name="projectSlug" aria-label="新项目标识" placeholder="标识，例如 my-app" maxLength={80}
            pattern="[a-z0-9]([a-z0-9\-]*[a-z0-9])?" title="小写字母、数字和连字符" required />
          <button className="button" type="submit" disabled={working}>创建</button>
        </form>
      )}
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
    </section>
  );
}
