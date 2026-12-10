"use client";

import { useState, type FormEvent } from "react";

import { isApiError, isUnauthorizedError } from "../../../lib/api-client/errors";
import { login, safeNextPath } from "../api";
import { useT } from "../../../lib/i18n";

export function LoginForm() {
  const t = useT();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setWorking(true);
    setError("");
    try {
      await login(String(form.get("email")), String(form.get("password")));
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.assign(safeNextPath(next, window.location.origin));
    } catch (failure) {
      setError(
        isUnauthorizedError(failure)
          ? t("邮箱或密码不正确。", "Wrong email or password.")
          : isApiError(failure) && failure.status === 429
            ? t("尝试次数过多，请几分钟后再试。", "Too many attempts. Try again in a few minutes.")
            : t("登录失败，请稍后重试。", "Could not sign in. Try again later.")
      );
      setWorking(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="surface panel auth-card" onSubmit={submit}>
        <h1 className="page-header__title">{t("登录 verify-home", "Sign in to verify-home")}</h1>
        <label className="auth-field">
          {t("邮箱", "Email")}
          <input name="email" type="email" autoComplete="username" required autoFocus />
        </label>
        <label className="auth-field">
          {t("密码", "Password")}
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <button className="button button--primary" type="submit" disabled={working}>
          {working ? t("正在登录…", "Signing in…") : t("登录", "Sign in")}
        </button>
      </form>
    </main>
  );
}
