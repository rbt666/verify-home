import { MetadataList } from "../../../components/data-display/metadata-list";
import { formatDateTime } from "../../../lib/date";
import type { PreviewRunDetail } from "../types";

export function PreviewMetadataPanel({ run }: { readonly run: PreviewRunDetail }) {
  return (
    <section className="surface panel">
      <h2 className="run-list__title">运行信息</h2>
      <MetadataList
        items={[
          { label: "环境", value: run.environment },
          { label: "来源", value: run.sourceName ?? run.sourceType },
          { label: "分支", value: run.branch },
          { label: "提交", value: run.commitSha },
          { label: "构建号", value: run.buildNumber },
          { label: "版本", value: run.appVersion },
          { label: "创建时间", value: formatDateTime(run.createdAt) },
          { label: "更新时间", value: formatDateTime(run.updatedAt), hidden: !run.updatedAt }
        ]}
      />
      {run.deviceInfo ? (
        <>
          <h3>设备信息</h3>
          <pre className="feedback-state__details">{JSON.stringify(run.deviceInfo, null, 2)}</pre>
        </>
      ) : null}
    </section>
  );
}
