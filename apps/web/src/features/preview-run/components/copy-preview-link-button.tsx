"use client";

import { useState } from "react";
import { useT } from "../../../lib/i18n";

export function CopyPreviewLinkButton({ label }: { readonly label?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    const href = window.location.href;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <button className="button" type="button" onClick={copyLink}>
      {copied ? t("已复制", "Copied") : label ?? t("复制链接", "Copy link")}
    </button>
  );
}
