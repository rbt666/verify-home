"use client";

import dynamic from "next/dynamic";

import { getLoginUrl } from "../../../lib/api-client/client";
import type { PreviewRunReport } from "../types";
import { useT } from "../../../lib/i18n";

/**
 * react-markdown + unified/remark/rehype 实测约 44 KB gz（生产构建里的单个异步 chunk），
 * 不该进这个以看截图为主的页面的首屏 chunk。next/dynamic 必须在**模块作用域**调用才切得出
 * 异步边界：只有 `report.status === "visible"` 时才挂载 MarkdownReport，匿名访客、分享链接
 * 和无报告的 run 永远不下载这个 chunk。
 *
 * `ssr: false` 在这里合法，因为整个子树本来就是客户端的（usePreviewRun 客户端取数）。
 * 注意：`./markdown-report` 故意不从 barrel 导出，那会击穿这个边界。
 */
const MarkdownReport = dynamic(
  () => import("./markdown-report").then((mod) => mod.MarkdownReport),
  { ssr: false }
);

export function PreviewRunReportPanel({
  report
}: {
  readonly report?: PreviewRunReport | undefined;
}) {
  const t = useT();
  if (report === undefined) {
    return null;
  }

  return (
    <section className="surface panel stack">
      <h2 className="run-list__title">{t("实现报告", "Report")}</h2>
      {report.status === "visible" ? (
        <MarkdownReport markdown={report.markdown} />
      ) : (
        <>
          <p className="muted">{t("这份实现报告的正文只对登录用户可见。", "Sign in to read this report.")}</p>
          <div>
            <a className="button button--primary" href={getLoginUrl()}>
              {t("登录后查看", "Sign in to view")}
            </a>
          </div>
        </>
      )}
    </section>
  );
}
