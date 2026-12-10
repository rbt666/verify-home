import { PageHeader, type PageHeaderProps } from "./page-header";

export interface ProjectPageLayoutProps extends PageHeaderProps {
  readonly children: React.ReactNode;
}

export function ProjectPageLayout({ children, ...header }: ProjectPageLayoutProps) {
  return (
    <main className="page-frame">
      <PageHeader {...header} />
      {children}
    </main>
  );
}
