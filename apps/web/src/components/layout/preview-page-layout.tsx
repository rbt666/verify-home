export interface PreviewPageLayoutProps {
  readonly header: React.ReactNode;
  readonly timeline: React.ReactNode;
  readonly viewer: React.ReactNode;
  readonly metadata: React.ReactNode;
  readonly reviewSlot?: React.ReactNode;
  readonly report?: React.ReactNode;
}

export function PreviewPageLayout({
  header,
  timeline,
  viewer,
  metadata,
  reviewSlot,
  report
}: PreviewPageLayoutProps) {
  return (
    <main className="page-frame">
      {header}
      <section className="grid-two">
        <div className="stack">
          {viewer}
          {reviewSlot}
          {report}
        </div>
        <aside className="stack">
          {timeline}
          {metadata}
        </aside>
      </section>
    </main>
  );
}
