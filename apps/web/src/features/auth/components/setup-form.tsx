"use client";

import { useEffect, useState, type FormEvent } from "react";

import { isApiError, toDisplayError } from "../../../lib/api-client/errors";
import type { AgentAccess } from "../../agent-access/api";
import { AgentInstallCommand } from "../../agent-access/components/agent-install-command";
import { completeSetup } from "../api";
import { useT } from "../../../lib/i18n";

export function SetupForm() {
  const t = useT();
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
          ? t("设置码不正确。服务重启后会更换设置码，请查看最新的启动日志。", "Wrong setup code. The code changes when the server restarts, so check the latest startup log.")
          : status === 409
            ? t("已经完成过设置，请直接登录。", "Setup is already complete. Sign in instead.")
            : t(`设置失败：${toDisplayError(failure).message}`, `Setup failed: ${toDisplayError(failure).message}`)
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
        <h1 className="page-header__title">{t("首次设置", "First-time setup")}</h1>
        <p className="muted">{t("创建管理员账号和第一个项目。", "Create the admin account and your first project.")}</p>
        <label className="auth-field">
          {t("设置码", "Setup code")}
          <input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" required />
          <small className="muted">
            {t("打开启动日志里的链接会自动填好。用 Docker 部署时，用下面的命令查看日志：", "Filled in for you when you open the link from the startup log. With Docker, show the log with: ")}
            <code>docker compose logs verify-home</code>
          </small>
        </label>
        <label className="auth-field">
          {t("管理员邮箱", "Admin email")}
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label className="auth-field">
          {t("密码（至少 8 位）", "Password (at least 8 characters)")}
          <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
        </label>
        <label className="auth-field">
          {t("项目名称", "Project name")}
          <input name="projectName" maxLength={160} defaultValue={t("我的项目", "My project")} required />
        </label>
        <label className="auth-field">
          {t("项目标识（小写字母、数字和连字符）", "Project ID (lowercase letters, digits and hyphens)")}
          <input name="projectSlug" maxLength={80} pattern="[a-z0-9]([a-z0-9\-]*[a-z0-9])?" defaultValue="my-project" required />
        </label>
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <button className="button button--primary" type="submit" disabled={working}>
          {working ? t("正在创建…", "Creating…") : t("创建", "Create")}
        </button>
      </form>
    </main>
  );
}

function SetupDone({ access }: { readonly access: AgentAccess }) {
  const t = useT();
  return (
    <main className="auth-page">
      <section className="surface panel auth-card auth-card--wide">
        <h1 className="page-header__title">{t("设置完成，接上你的 Agent", "All set. Connect your agent")}</h1>
        <AgentInstallCommand access={access} />
        <div className="toolbar">
          <a className="button" href="/">{t("我已保存，进入工作台", "I've saved it, continue")}</a>
        </div>
      </section>
    </main>
  );
}
