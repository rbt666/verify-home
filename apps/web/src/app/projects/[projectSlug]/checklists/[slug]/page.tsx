import { ChecklistPage } from "../../../../../features/checklist";

interface ChecklistRouteProps {
  readonly params: Promise<{
    readonly projectSlug: string;
    readonly slug: string;
  }>;
}

export default async function ChecklistRoute({ params }: ChecklistRouteProps) {
  const { projectSlug, slug } = await params;
  return <ChecklistPage projectSlug={projectSlug} slug={slug} />;
}
