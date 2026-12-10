"use client";

import { useEffect, useState, type FormEvent } from "react";

import { isApiError, toDisplayError } from "../../../lib/api-client/errors";
import type { AgentAccess } from "../../agent-access/api";
import { AgentInstallCommand } from "../../agent-access/components/agent-install-command";
import { completeSetup } from "../api";

export function SetupForm() {
  const [code, setCode] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AgentAccess>();

  useEffect(() => {
    setCode(new URLSearchParams(window.location.search).get("code") ?? "");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setWorking(true);
    setError("");
    try {
      const created = await completeSetup({
        code,
        email: String(form.get("email")),
        password: String(form.get("password")),
        projectName: String(form.get("projectName")),
        projectSlug: String(form.get("projectSlug"))
      });
      // 设置码已失效，也不该留在地址栏和历史记录里。
      window.history.replaceState(null, "", "/setup");
      setResult(created);
    } catch (failure) {
      const status = isApiError(failure) ? failure.status : 0;
      setError(
        status === 403
          ? "设置码不正确。服务重启后会更换设置码，请查看最新的启动日志。"
          : status === 409
            ? "已经完成过设置，请直接登录。"
            : `设置失败：${toDisplayError(failure).message}`
      );
      setWorking(false);
    }
  }

  if (result) {
    return <SetupDone access={result} />;
  }

  return (
    <main className="auth-page">
      <form className="surface panel auth-card" onSubmit={submit}>
        <h1 className="page-header__title">首次设置</h1>
        <p className="muted">创建管理员账号和第一个项目。</p>
        <label className="auth-field">
          设置码
          <input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" required />
          <small className="muted">
            打开启动日志里的链接会自动填好。用 Docker 部署时运行 <code>docker compose logs verify-home</code> 查看。
          </small>
        </label>
        <label className="auth-field">
          管理员邮箱
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label className="auth-field">
          密码（至少 8 位）
          <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
        </label>
        <label className="auth-field">
          项目名称
          <input name="projectName" maxLength={160} defaultValue="我的项目" required />
        </label>
        <label className="auth-field">
          项目标识（小写字母、数字和连字符）
          <input name="projectSlug" maxLength={80} pattern="[a-z0-9]([a-z0-9\-]*[a-z0-9])?" defaultValue="my-project" required />
        </label>
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <button className="button button--primary" type="submit" disabled={working}>
          {working ? "正在创建…" : "创建"}
        </button>
      </form>
    </main>
  );
}

function SetupDone({ access }: { readonly access: AgentAccess }) {
  return (
    <main className="auth-page">
      <section className="surface panel auth-card auth-card--wide">
        <h1 className="page-header__title">设置完成，接上你的 Agent</h1>
        <AgentInstallCommand access={access} />
        <div className="toolbar">
          <a className="button" href="/">我已保存，进入工作台</a>
        </div>
      </section>
    </main>
  );
}
