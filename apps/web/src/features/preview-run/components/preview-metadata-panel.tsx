"use client";

import { MetadataList } from "../../../components/data-display/metadata-list";
import { formatDateTime } from "../../../lib/date";
import type { PreviewRunDetail } from "../types";
import { useT } from "../../../lib/i18n";

export function PreviewMetadataPanel({ run }: { readonly run: PreviewRunDetail }) {
  const t = useT();
  return (
    <section className="surface panel">
      <h2 className="run-list__title">{t("运行信息", "Run details")}</h2>
      <MetadataList
        items={[
          { label: t("环境", "Environment"), value: run.environment },
          { label: t("来源", "Source"), value: run.sourceName ?? run.sourceType },
          { label: t("分支", "Branch"), value: run.branch },
          { label: t("提交", "Commit"), value: run.commitSha },
          { label: t("构建号", "Build"), value: run.buildNumber },
          { label: t("版本", "Version"), value: run.appVersion },
          { label: t("创建时间", "Created"), value: formatDateTime(run.createdAt) },
          { label: t("更新时间", "Updated"), value: formatDateTime(run.updatedAt), hidden: !run.updatedAt }
        ]}
      />
      {run.deviceInfo ? (
        <>
          <h3>{t("设备信息", "Device")}</h3>
          <pre className="feedback-state__details">{JSON.stringify(run.deviceInfo, null, 2)}</pre>
        </>
      ) : null}
    </section>
  );
}
