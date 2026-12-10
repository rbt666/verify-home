"use client";

import { useState } from "react";

export function CopyPreviewLinkButton({ label = "复制链接" }: { readonly label?: string }) {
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
      {copied ? "已复制" : label}
    </button>
  );
}
