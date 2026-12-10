import { ProjectArchivePage } from "../../features/project";

interface ProjectsPageProps {
  readonly searchParams: Promise<{ readonly project?: string | string[] }>;
}

export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const query = await searchParams;
  const selectedProjectSlug = Array.isArray(query.project) ? query.project[0] : query.project;
  return (
    <ProjectArchivePage
      {...(selectedProjectSlug !== undefined ? { selectedProjectSlug } : {})}
    />
  );
}
