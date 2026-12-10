"use client";

import { useT } from "../../lib/i18n";

export interface MetadataItem {
  readonly label: string;
  readonly value: React.ReactNode;
  readonly hidden?: boolean;
}

export function MetadataList({ items }: { readonly items: readonly MetadataItem[] }) {
  const t = useT();
  const visibleItems = items.filter((item) => !item.hidden && item.value !== undefined && item.value !== "");

  if (visibleItems.length === 0) {
    return <p className="muted">{t("暂无元数据", "No details")}</p>;
  }

  return (
    <dl className="metadata-list">
      {visibleItems.map((item) => (
        <div key={item.label} style={{ display: "contents" }}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
