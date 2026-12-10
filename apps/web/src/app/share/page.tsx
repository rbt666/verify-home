"use client";

import { EmptyState } from "../../components/feedback/empty-state";
import { PageHeader } from "../../components/layout/page-header";
import { useT } from "../../lib/i18n";

export default function ShareEntryPage() {
  const t = useT();
  return (
    <main className="page-frame">
      <PageHeader title={t("分享预览", "Shared runs")} description={t("别人发来的分享链接可以直接打开，只能查看，不能修改。", "Open a share link someone sent you. Shared runs are read-only.")} />
      <EmptyState title={t("等待分享链接", "Waiting for a link")} message={t("打开具体分享链接后会进入只读预览页。", "Open a share link to view the run.")} />
    </main>
  );
}
