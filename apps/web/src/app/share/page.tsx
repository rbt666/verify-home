import { EmptyState } from "../../components/feedback/empty-state";
import { PageHeader } from "../../components/layout/page-header";

export default function ShareEntryPage() {
  return (
    <main className="page-frame">
      <PageHeader title="分享预览" description="分享 token 路由会由 Web Share 模块接入。" />
      <EmptyState title="等待分享链接" message="打开具体分享链接后会进入只读预览页。" />
    </main>
  );
}
