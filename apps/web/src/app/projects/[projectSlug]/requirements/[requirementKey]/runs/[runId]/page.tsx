import { PreviewRunPage } from "../../../../../../../features/preview-run";
import { ReviewPanel } from "../../../../../../../features/review";
import { ShareLinkButton } from "../../../../../../../features/share-link";

interface RouteProps {
  readonly params: Promise<{
    readonly runId: string;
  }>;
}

export default async function PreviewRunDetailRoute({ params }: RouteProps) {
  const { runId } = await params;
  return (
    <PreviewRunPage
      runId={runId}
      actionsSlot={<ShareLinkButton runId={runId} />}
      reviewSlot={<ReviewPanel runId={runId} />}
    />
  );
}
