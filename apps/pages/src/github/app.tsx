import { useEffect, useMemo, useState } from "react";

import { ChecklistPage } from "../../../web/src/features/checklist/components/checklist-page";
import { createApiClient } from "../../../web/src/lib/api-client/client";
import { isUnauthorizedError } from "../../../web/src/lib/api-client/errors";
import { useT } from "../../../web/src/lib/i18n";
import { SandboxedPage } from "../sandboxed-page";
import { TopBar } from "../site";
import { Connect } from "./connect";
import { GitHubError, GitHubRepository } from "./repository";
import type { Route } from "./route";
import { GitHubChecklistStore } from "./store";

const tokenKey = (repository: string) => `verify-home:github-token:${repository.toLowerCase()}`;

export function GitHubApp({ route }: { readonly route: Route }) {
  const t = useT();
  const [token, setToken] = useState(() => (route.repository ? localStorage.getItem(tokenKey(route.repository)) : null));
  const [rejected, setRejected] = useState(false);
  const repository = useMemo(
    () => (route.repository && token ? new GitHubRepository(route.repository, token) : undefined),
    [route.repository, token]
  );

  function connected(name: string, newToken: string) {
    localStorage.setItem(tokenKey(name), newToken);
    if (name === route.repository) {
      setRejected(false);
      setToken(newToken);
    } else {
      window.location.hash = `#/${name}`;
    }
  }

  function disconnect(wasRejected: boolean) {
    localStorage.removeItem(tokenKey(route.repository!));
    setRejected(wasRejected);
    setToken(null);
  }

  if (repository === undefined) {
    return (
      <div className="demo">
        <TopBar />
        <Connect repository={route.repository} rejected={rejected} onConnected={connected} />
      </div>
    );
  }

  return (
    <div className="demo">
      <TopBar>
        <a href={`#/${repository.name}`}>{t("全部验收单", "Checklists")}</a>
        <button className="link-button" type="button" onClick={() => disconnect(false)}>{t("断开", "Disconnect")}</button>
      </TopBar>
      <PublicWarning repository={repository} />
      {route.checklist !== undefined ? (
        <Checklist repository={repository} slug={route.checklist} onRejected={() => disconnect(true)} />
      ) : route.preview !== undefined ? (
        <Preview repository={repository} id={route.preview} onRejected={() => disconnect(true)} />
      ) : (
        <ChecklistList repository={repository} onRejected={() => disconnect(true)} />
      )}
    </div>
  );
}

interface ViewProps {
  readonly repository: GitHubRepository;
  readonly onRejected: () => void;
}

function Checklist({ repository, slug, onRejected }: ViewProps & { readonly slug: string }) {
  const t = useT();
  const store = useMemo(() => new GitHubChecklistStore(repository, slug), [repository, slug]);
  const client = useMemo(
    () => createApiClient({ baseUrl: "https://github.invalid", fetchImpl: store.fetch }),
    [store]
  );
  return (
    <div className="demo-checklist">
      <ChecklistPage
        projectSlug={repository.name}
        slug={slug}
        client={client}
        handedBackNote={t(
          `已写入仓库。回去对 Agent 说：“${slug} 验收完了”。`,
          `Saved to the repository. Now tell your agent: "I finished reviewing ${slug}".`
        )}
        renderError={(error) => store.conflictingDraft ? (
          <section role="alert" className="surface panel stack">
            <p>{t("本机草稿与仓库版本不一致。为避免覆盖，请先下载本机草稿，再打开最新结果核对。", "The local draft and repository versions differ. Save your draft before opening the latest results.")}</p>
            <a download={`${slug}-draft.json`} href={`data:application/json;charset=utf-8,${encodeURIComponent(store.conflictingDraft)}`}>
              {t("下载本机草稿", "Download local draft")}
            </a>
            <button type="button" className="button" onClick={() => {
              if (window.confirm(t("确定丢弃本机草稿？", "Discard this local draft?"))) {
                store.discardConflict();
                window.location.reload();
              }
            }}>{t("丢弃本机草稿并查看最新结果", "Discard local draft and open latest results")}</button>
          </section>
        ) : <Problem error={error} rejected={isUnauthorizedError(error)} onRejected={onRejected} />}
      />
      <p className="demo-footer">
        {t("交给 Agent 之前，结果和备注只存在这个浏览器里；截图会直接传到仓库。", "Until you hand back, results and notes stay in this browser. Screenshots go to the repository right away.")}
      </p>
    </div>
  );
}

function ChecklistList({ repository, onRejected }: ViewProps) {
  const t = useT();
  const list = useLoaded(() => repository.listFolders("checklists"), [repository]);
  if (list.error !== undefined) return <Problem error={list.error} onRejected={onRejected} />;
  return (
    <main>
      <section className="demo-intro">
        <h1>{t("验收单", "Checklists")}</h1>
        <p>{repository.name}</p>
      </section>
      {list.data === undefined ? (
        <p>{t("正在加载…", "Loading…")}</p>
      ) : list.data.length === 0 ? (
        <section className="surface panel stack">
          <p>{t("已连接，还没有验收单。对 Agent 说：", "Connected. There are no checklists yet. Tell your agent:")}</p>
          <p><strong>{t("“做完后用 verify-home 发一张验收单给我。”", "\"When you're done, send me a checklist with verify-home.\"")}</strong></p>
        </section>
      ) : (
        <ul className="checklist-links">
          {list.data.map((slug) => (
            <li key={slug}><a className="surface" href={`#/${repository.name}/${slug}`}>{slug}</a></li>
          ))}
        </ul>
      )}
    </main>
  );
}

function Preview({ repository, id, onRejected }: ViewProps & { readonly id: string }) {
  const t = useT();
  const page = useLoaded(async () => {
    const html = await repository.readBlob(`previews/${id}.html`);
    if (html === undefined) {
      throw new GitHubError(404, t("仓库里没有这个网页，或者令牌看不到这个仓库。", "This page is not in the repository, or the token cannot see the repository."));
    }
    return html.text();
  }, [repository, id]);
  if (page.error !== undefined) return <Problem error={page.error} onRejected={onRejected} />;
  if (page.data === undefined) return <p>{t("正在加载…", "Loading…")}</p>;
  return <div className="preview"><SandboxedPage title={t("网页预览", "Page preview")} html={page.data} /></div>;
}

function PublicWarning({ repository }: { readonly repository: GitHubRepository }) {
  const t = useT();
  const info = useLoaded(() => repository.info(), [repository]);
  if (info.data?.private !== false) return null;
  return (
    <p className="warning" role="note">
      {t("这个仓库是公开的，任何人都能看到里面的验收单、备注和截图。", "This repository is public. Anyone can see its checklists, notes and screenshots.")}{" "}
      <a href={`https://github.com/${repository.name}/settings#danger-zone`} target="_blank" rel="noreferrer">
        {t("改成私有", "Make it private")}
      </a>
    </p>
  );
}

function Problem({ error, rejected, onRejected }: { readonly error: unknown; readonly rejected?: boolean; readonly onRejected: () => void }) {
  const t = useT();
  const expired = rejected || (error instanceof GitHubError && error.status === 401);
  return (
    <section className="surface panel stack" role="alert">
      <h1 className="problem-title">{expired ? t("GitHub 令牌已失效", "The GitHub token no longer works") : t("打不开", "Could not open this")}</h1>
      {expired ? null : <p>{error instanceof Error ? error.message : String(error)}</p>}
      <div>
        {expired ? (
          <button className="button button--primary" type="button" onClick={onRejected}>{t("重新连接", "Connect again")}</button>
        ) : (
          <button className="button" type="button" onClick={() => window.location.reload()}>{t("重试", "Try again")}</button>
        )}
      </div>
    </section>
  );
}

function useLoaded<T>(load: () => Promise<T>, dependencies: readonly unknown[]): { readonly data?: T; readonly error?: unknown } {
  const [state, setState] = useState<{ data?: T; error?: unknown }>({});
  useEffect(() => {
    let current = true;
    setState({});
    load().then(
      (data) => current && setState({ data }),
      (error: unknown) => current && setState({ error })
    );
    return () => {
      current = false;
    };
  }, dependencies);
  return state;
}
