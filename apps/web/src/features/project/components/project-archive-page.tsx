"use client";

import Link from "next/link";

import { EmptyState } from "../../../components/feedback/empty-state";
import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { PageHeader } from "../../../components/layout/page-header";
import { ProjectSubmissionGallery } from "../../preview-run/components/project-submission-gallery";
import { useProjectList } from "../hooks/use-project-list";
import { useT } from "../../../lib/i18n";

export function ProjectArchivePage({
  selectedProjectSlug
}: {
  readonly selectedProjectSlug?: string;
}) {
  const t = useT();
  const state = useProjectList();

  return (
    <main className="page-frame">
      <PageHeader
        eyebrow={t("截图归档", "Screenshots")}
        title={t("每次提交，一眼回看", "Every run at a glance")}
        description={t("选择项目，直接浏览每次提交的首张截图与验收状态。", "Pick a project to see the first screenshot and review status of each run.")}
      />

      {state.status === "idle" || state.status === "loading" ? (
        <LoadingState message={t("正在整理项目归档", "Loading projects")} />
      ) : null}
      {state.status === "error" ? <ErrorState error={state.error} /> : null}
      {state.status === "success" && state.data.data.length === 0 ? (
        <EmptyState title={t("暂无截图归档", "No screenshots yet")} message={t("收到第一条预览上传后，项目会出现在这里。", "Projects appear here after the first upload.")} />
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
  const t = useT();
  const selectedProject =
    projects.find((project) => project.slug === selectedProjectSlug) ?? projects[0];

  if (selectedProject === undefined) return null;

  return (
    <>
      <nav className="project-tabs" aria-label={t("选择项目", "Choose a project")}>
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
