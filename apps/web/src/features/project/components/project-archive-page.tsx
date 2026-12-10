"use client";

import Link from "next/link";

import { EmptyState } from "../../../components/feedback/empty-state";
import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { PageHeader } from "../../../components/layout/page-header";
import { ProjectSubmissionGallery } from "../../preview-run/components/project-submission-gallery";
import { useProjectList } from "../hooks/use-project-list";

export function ProjectArchivePage({
  selectedProjectSlug
}: {
  readonly selectedProjectSlug?: string;
}) {
  const state = useProjectList();

  return (
    <main className="page-frame">
      <PageHeader
        eyebrow="截图归档"
        title="每次提交，一眼回看"
        description="选择项目，直接浏览每次提交的首张截图与验收状态。"
      />

      {state.status === "idle" || state.status === "loading" ? (
        <LoadingState message="正在整理项目归档" />
      ) : null}
      {state.status === "error" ? <ErrorState error={state.error} /> : null}
      {state.status === "success" && state.data.data.length === 0 ? (
        <EmptyState title="暂无截图归档" message="收到第一条预览上传后，项目会出现在这里。" />
      ) : null}
      {state.status === "success" && state.data.data.length > 0 ? (
        <LoadedProjectArchive
          projects={state.data.data}
          {...(selectedProjectSlug !== undefined ? { selectedProjectSlug } : {})}
        />
      ) : null}
    </main>
  );
}

function LoadedProjectArchive({
  projects,
  selectedProjectSlug
}: {
  readonly projects: import("../types").ProjectArchiveItem[];
  readonly selectedProjectSlug?: string;
}) {
  const selectedProject =
    projects.find((project) => project.slug === selectedProjectSlug) ?? projects[0];

  if (selectedProject === undefined) return null;

  return (
    <>
      <nav className="project-tabs" aria-label="选择项目">
        {projects.map((project) => {
          const active = project.id === selectedProject.id;
          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={active ? "is-active" : undefined}
              href={`/projects?project=${encodeURIComponent(project.slug)}`}
              key={project.id}
              scroll={false}
            >
              <span>{project.name}</span>
              <small>{project.runCount}</small>
            </Link>
          );
        })}
      </nav>
      <ProjectSubmissionGallery
        key={selectedProject.slug}
        projectName={selectedProject.name}
        projectSlug={selectedProject.slug}
      />
    </>
  );
}
