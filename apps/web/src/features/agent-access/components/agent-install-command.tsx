"use client";

import { useState } from "react";

import { buildInstallCommand, type AgentAccess } from "../api";

export function AgentInstallCommand({ access }: { readonly access: AgentAccess }) {
  const [copied, setCopied] = useState("");
  const command = buildInstallCommand(access);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied("已复制。");
    } catch {
      setCopied("浏览器不允许自动复制，请手动选中上面的内容。");
    }
  }

  return (
    <div className="stack">
      <p>
        在 <strong>Agent 运行的那台机器</strong>上粘贴执行。它会保存“{access.project.name}”的凭据，并安装 Claude
        Code、Codex 等 Agent 使用的 Skill。<strong>这段命令只显示这一次。</strong>
      </p>
      <textarea className="auth-config" aria-label="Agent 安装命令" readOnly rows={7} value={command}
        onFocus={(event) => event.target.select()} />
      <div className="toolbar">
        <button className="button button--primary" type="button" onClick={() => void copy()}>复制命令</button>
        <span role="status">{copied}</span>
      </div>
      <p className="muted">装好后重新打开 Agent，对它说：“做完后用 verify-home 发一张验收单给我。”</p>
    </div>
  );
}
