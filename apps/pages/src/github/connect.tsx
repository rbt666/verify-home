import { useState, type FormEvent } from "react";

import { useT } from "../../../web/src/lib/i18n";
import { GitHubError, GitHubRepository } from "./repository";
import { normalizeRepository } from "./route";

export function Connect({
  repository: linked,
  rejected,
  onConnected
}: {
  /** Set when a link to this repository was opened. */
  readonly repository: string | undefined;
  readonly rejected: boolean;
  readonly onConnected: (repository: string, token: string) => void;
}) {
  const t = useT();
  const [name, setName] = useState(linked ?? "");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [copied, setCopied] = useState(false);
  const site = window.location.href.replace(/[#?].*$/u, "").replace(/\/(index\.html)?$/u, "");
  const command = `curl -fsSL ${site}/agent/install.sh | sh -s -- ${site} --github`;
  const repository = normalizeRepository(name);

  async function connect(event: FormEvent) {
    event.preventDefault();
    if (repository === undefined) {
      setProblem(t("仓库要写成“用户名/仓库名”。", "Write the repository as owner/name."));
      return;
    }
    setBusy(true);
    setProblem(undefined);
    try {
      const candidate = new GitHubRepository(repository, token.trim());
      await candidate.info();
      await candidate.checkWriteAccess();
      onConnected(repository, token.trim());
    } catch (error) {
      setProblem(explain(error));
      setBusy(false);
    }
  }

  function explain(error: unknown): string {
    const status = error instanceof GitHubError ? error.status : 0;
    if (status === 401) return t("GitHub 不认这个令牌。请检查有没有复制完整、有没有过期。", "GitHub rejected this token. Check that you copied all of it and that it has not expired.");
    if (status === 404) return t("令牌看不到这个仓库。请检查仓库名，以及创建令牌时有没有选中它。", "The token cannot see this repository. Check the name, and that you selected it when creating the token.");
    if (status === 403) return t("令牌不能写入。创建时要选中这个仓库，并把 Contents 设为 Read and write。", "The token cannot write. Select this repository and set Contents to Read and write.");
    if (status === 409) return t("仓库还是空的。请先运行第 1 步的命令。", "The repository is empty. Run the command from step 1 first.");
    return t("连不上 GitHub，请稍后重试。", "Could not reach GitHub. Try again.");
  }

  return (
    <main className="connect">
      <section className="demo-intro">
        <h1>{linked ? t("连接这个仓库", "Connect to this repository") : t("用自己的 GitHub 仓库", "Use your own GitHub repository")}</h1>
        <p>
          {rejected
            ? t("之前的令牌已失效，请换一个新的。", "The previous token no longer works. Create a new one.")
            : t("验收单、结果和截图都存在你的仓库里，不需要服务器。每个浏览器连接一次就行。", "Checklists, results and screenshots are kept in your repository. No server needed. Connect each browser once.")}
        </p>
      </section>

      {linked ? null : (
        <section className="surface panel stack">
          <h2>{t("1. 在 Agent 运行的机器上执行", "1. Run this where your agent works")}</h2>
          <pre className="command">{command}</pre>
          <div>
            <button
              className="button"
              type="button"
              onClick={() => void navigator.clipboard.writeText(command).then(() => setCopied(true), () => undefined)}
            >
              {copied ? t("已复制", "Copied") : t("复制命令", "Copy command")}
            </button>
          </div>
          <p className="muted">
            {t(
              "它会安装 Skill，并在你的账号下创建私有仓库 verify-home-data。需要先用 gh auth login 登录 GitHub CLI。",
              "It installs the skill and creates the private repository verify-home-data in your account. Sign in to the GitHub CLI first with gh auth login."
            )}
          </p>
        </section>
      )}

      <form className="surface panel stack" onSubmit={(event) => void connect(event)}>
        <h2>{linked ? t("粘贴 GitHub 令牌", "Paste a GitHub token") : t("2. 让这个浏览器能读写仓库", "2. Let this browser read and write the repository")}</h2>
        <label className="connect-field">
          <span>{t("仓库", "Repository")}</span>
          <input value={name} placeholder="you/verify-home-data" autoCapitalize="none" autoCorrect="off" spellCheck={false} required onChange={(event) => setName(event.target.value)} />
        </label>
        <div>
          <p>
            <a className="text-link" href={tokenUrl(repository)} target="_blank" rel="noreferrer">
              {t("在 GitHub 上创建令牌 ↗", "Create a token on GitHub ↗")}
            </a>
          </p>
          <ul className="connect-steps">
            <li>{t("Repository access：选 Only select repositories，再选中上面这个仓库。", "Repository access: choose Only select repositories, then the repository above.")}</li>
            <li>{t("Permissions：Contents 要是 Read and write（链接里已经填好）。", "Permissions: Contents must be Read and write (the link fills this in).")}</li>
          </ul>
        </div>
        <label className="connect-field">
          <span>{t("令牌", "Token")}</span>
          <input type="password" value={token} placeholder="github_pat_…" autoComplete="off" required onChange={(event) => setToken(event.target.value)} />
        </label>
        {problem ? <p role="alert" className="problem">{problem}</p> : null}
        <div>
          <button className="button button--primary" type="submit" disabled={busy}>{busy ? t("正在检查…", "Checking…") : t("连接", "Connect")}</button>
        </div>
        <p className="muted">
          {t("令牌只存在这个浏览器里，只会发给 api.github.com。", "The token stays in this browser and is sent only to api.github.com.")}
        </p>
      </form>
    </main>
  );
}

function tokenUrl(repository: string | undefined): string {
  const query = new URLSearchParams({
    name: "verify-home",
    description: "Lets verify-home read and write checklists",
    expires_in: "90",
    contents: "write",
    ...(repository !== undefined ? { target_name: repository.split("/")[0]! } : {})
  });
  return `https://github.com/settings/personal-access-tokens/new?${query}`;
}
