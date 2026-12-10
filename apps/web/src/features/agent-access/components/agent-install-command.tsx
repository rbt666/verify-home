"use client";

import { useState } from "react";

import { buildInstallCommand, type AgentAccess } from "../api";
import { useT } from "../../../lib/i18n";

export function AgentInstallCommand({ access }: { readonly access: AgentAccess }) {
  const t = useT();
  const [copied, setCopied] = useState("");
  const command = buildInstallCommand(access);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(t("已复制。", "Copied."));
    } catch {
      setCopied(t("浏览器不允许自动复制，请手动选中上面的内容。", "The browser blocked copying. Select the text above instead."));
    }
  }

  return (
    <div className="stack">
      <p>
        {t(
          `在 Agent 运行的那台机器上粘贴执行。它会保存“${access.project.name}”的凭据，并安装 Claude Code、Codex 等 Agent 使用的 Skill。`,
          `Paste this on the machine where your agent runs. It stores the credentials for "${access.project.name}" and installs the skill for Claude Code, Codex and other agents. `
        )}
        <strong>{t("这段命令只显示这一次。", "It is shown only once.")}</strong>
      </p>
      <textarea className="auth-config" aria-label={t("Agent 安装命令", "Agent install command")} readOnly rows={7} value={command}
        onFocus={(event) => event.target.select()} />
      <div className="toolbar">
        <button className="button button--primary" type="button" onClick={() => void copy()}>{t("复制命令", "Copy command")}</button>
        <span role="status">{copied}</span>
      </div>
      <p className="muted">{t("装好后重新打开 Agent，对它说：“做完后用 verify-home 发一张验收单给我。”", "Then restart your agent and tell it: \"When you're done, send me a checklist with verify-home.\"")}</p>
    </div>
  );
}
