"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { getSession, logout, type AuthSession } from "../../features/auth/api";
import { getLoginUrl } from "../../lib/api-client/client";

export function AppShell({ children }: { readonly children: React.ReactNode }) {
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
    return children;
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
      <aside className="app-sidebar" aria-label="主导航">
        <Link className="app-brand" href="/">
          <span className="app-brand__name">verify-home</span>
          <span className="app-brand__meta">Preview acceptance</span>
        </Link>
        <nav className="app-nav">
          <span className="app-nav__label">工作区</span>
          <Link href="/">验收单</Link>
          <Link href="/projects">截图归档</Link>
          <Link href="/upload">文件上传</Link>
          <Link href="/share">分享</Link>
          <Link href="/agent-access">Agent 接入</Link>
        </nav>
        {session?.managed ? (
          <div className="app-account">
            {session.user ? (
              <>
                <span title={session.user.email}>{session.user.email}</span>
                <button type="button" onClick={() => void signOut()}>退出登录</button>
                {logoutFailed ? <span role="alert">退出失败，请重试</span> : null}
              </>
            ) : (
              <a href={getLoginUrl()}>登录</a>
            )}
          </div>
        ) : null}
      </aside>
      <div className="app-main">{children}</div>
    </div>
  );
}
