"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { getSession, logout, type AuthSession } from "../../features/auth/api";
import { getLoginUrl } from "../../lib/api-client/client";
import { LanguageSwitch, useT } from "../../lib/i18n";

export function AppShell({ children }: { readonly children: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const standalone = pathname === "/login" || pathname === "/setup";
  const [session, setSession] = useState<AuthSession>();
  const [logoutFailed, setLogoutFailed] = useState(false);

  useEffect(() => {
    if (standalone) return;
    let cancelled = false;
    getSession()
      .then((value) => {
        if (cancelled) return;
        if (value.setupRequired) {
          window.location.replace("/setup");
          return;
        }
        setSession(value);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [standalone]);

  if (standalone) {
    return (
      <>
        <div className="auth-language"><LanguageSwitch /></div>
        {children}
      </>
    );
  }

  async function signOut() {
    setLogoutFailed(false);
    try {
      await logout();
      window.location.assign("/login");
    } catch {
      setLogoutFailed(true);
    }
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar" aria-label={t("主导航", "Main navigation")}>
        <Link className="app-brand" href="/">
          <span className="app-brand__name">verify-home</span>
          <span className="app-brand__meta">Preview acceptance</span>
        </Link>
        <nav className="app-nav">
          <span className="app-nav__label">{t("工作区", "Workspace")}</span>
          <Link href="/">{t("验收单", "Checklists")}</Link>
          <Link href="/projects">{t("截图归档", "Screenshots")}</Link>
          <Link href="/upload">{t("文件上传", "Files")}</Link>
          <Link href="/share">{t("分享", "Share")}</Link>
          <Link href="/agent-access">{t("Agent 接入", "Agent access")}</Link>
        </nav>
        {session?.managed ? (
          <div className="app-account">
            {session.user ? (
              <>
                <span title={session.user.email}>{session.user.email}</span>
                <button type="button" onClick={() => void signOut()}>{t("退出登录", "Sign out")}</button>
                {logoutFailed ? <span role="alert">{t("退出失败，请重试", "Could not sign out. Try again.")}</span> : null}
              </>
            ) : (
              <a href={getLoginUrl()}>{t("登录", "Sign in")}</a>
            )}
          </div>
        ) : null}
        <LanguageSwitch />
      </aside>
      <div className="app-main">{children}</div>
    </div>
  );
}
