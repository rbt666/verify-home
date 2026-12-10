import { SharedPreviewPage } from "../../../features/share-link";

interface RouteProps {
  readonly params: Promise<{
    readonly shareToken: string;
  }>;
}

export default async function SharedPreviewRoute({ params }: RouteProps) {
  const { shareToken } = await params;
  return <SharedPreviewPage shareToken={shareToken} />;
}
