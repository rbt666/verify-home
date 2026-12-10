"use client";

import { useState, type FormEvent } from "react";

import { isApiError, isUnauthorizedError } from "../../../lib/api-client/errors";
import { login, safeNextPath } from "../api";

export function LoginForm() {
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
          ? "邮箱或密码不正确。"
          : isApiError(failure) && failure.status === 429
            ? "尝试次数过多，请几分钟后再试。"
            : "登录失败，请稍后重试。"
      );
      setWorking(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="surface panel auth-card" onSubmit={submit}>
        <h1 className="page-header__title">登录 verify-home</h1>
        <label className="auth-field">
          邮箱
          <input name="email" type="email" autoComplete="username" required autoFocus />
        </label>
        <label className="auth-field">
          密码
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <button className="button button--primary" type="submit" disabled={working}>
          {working ? "正在登录…" : "登录"}
        </button>
      </form>
    </main>
  );
}
