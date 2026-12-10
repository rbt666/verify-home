"use client";

import { useCallback, useEffect, useState } from "react";

import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { PreviewPageLayout } from "../../../components/layout/preview-page-layout";
import type { ApiClient } from "../../../lib/api-client/client";
import { CopyPreviewLinkButton } from "./copy-preview-link-button";
import { PreviewHeader } from "./preview-header";
import { PreviewMetadataPanel } from "./preview-metadata-panel";
import { PreviewRunReportPanel } from "./preview-run-report-panel";
import { PreviewTimeline } from "./preview-timeline";
import { ScreenshotGallery } from "./screenshot-gallery";
import { ScreenshotViewer } from "./screenshot-viewer";
import { usePreviewRun } from "../hooks/use-preview-run";
import { useStepNavigation } from "../hooks/use-step-navigation";
import { useT } from "../../../lib/i18n";

type ViewerMode = "single" | "grid";

export function PreviewRunPage({
  runId,
  client,
  actionsSlot,
  reviewSlot
}: {
  readonly runId: string;
  readonly client?: ApiClient;
  readonly actionsSlot?: React.ReactNode;
  readonly reviewSlot?: React.ReactNode;
}) {
  const t = useT();
  const state = usePreviewRun(runId, { client });

  if (state.status === "idle" || state.status === "loading") {
    return <LoadingState message={t("正在加载预览详情", "Loading run")} />;
  }

  if (state.status === "error") {
    return <ErrorState error={state.error} />;
  }

  return <LoadedPreviewRunPage run={state.data} actionsSlot={actionsSlot} reviewSlot={reviewSlot} />;
}

function LoadedPreviewRunPage({
  run,
  actionsSlot,
  reviewSlot
}: {
  readonly run: import("../types").PreviewRunDetail;
  readonly actionsSlot?: React.ReactNode;
  readonly reviewSlot?: React.ReactNode;
}) {
  const t = useT();
  const navigation = useStepNavigation(run.steps);
  const [viewerMode, setViewerMode] = useState<ViewerMode>("grid");
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    window.addEventListener("keydown", navigation.handleKeyDown);
    return () => window.removeEventListener("keydown", navigation.handleKeyDown);
  }, [navigation.handleKeyDown]);

  useEffect(() => {
    if (!isFullscreen) {
      return;
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isFullscreen]);

  const handleSelectStep = useCallback(
    (stepId: string) => {
      navigation.setActiveStepId(stepId);
      if (viewerMode === "grid") {
        document
          .getElementById(`step-${stepId}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [navigation, viewerMode]
  );

  return (
    <PreviewPageLayout
      header={
        <PreviewHeader
          run={run}
          actions={
            <>
              <CopyPreviewLinkButton />
              {actionsSlot}
            </>
          }
        />
      }
      viewer={
        <div className={isFullscreen ? "stack viewer-shell viewer-shell--fullscreen" : "stack"}>
          <div className="viewer-toolbar">
            <div className="segmented" role="group" aria-label={t("截图视图", "Screenshot view")}>
              <button
                type="button"
                className={
                  viewerMode === "single"
                    ? "segmented__button segmented__button--active"
                    : "segmented__button"
                }
                aria-pressed={viewerMode === "single"}
                onClick={() => setViewerMode("single")}
              >
                {t("单图", "Single")}
              </button>
              <button
                type="button"
                className={
                  viewerMode === "grid"
                    ? "segmented__button segmented__button--active"
                    : "segmented__button"
                }
                aria-pressed={viewerMode === "grid"}
                onClick={() => setViewerMode("grid")}
              >
                {t("平铺全部", "All")}
              </button>
            </div>
            <button
              type="button"
              className="button"
              aria-pressed={isFullscreen}
              onClick={() => setIsFullscreen((value) => !value)}
            >
              {isFullscreen ? t("退出全屏 (Esc)", "Exit full screen (Esc)") : t("网页全屏", "Full screen")}
            </button>
          </div>
          {viewerMode === "single" ? (
            <ScreenshotViewer step={navigation.activeStep} />
          ) : (
            <ScreenshotGallery steps={navigation.orderedSteps} />
          )}
        </div>
      }
      timeline={
        <PreviewTimeline
          steps={navigation.orderedSteps}
          activeStepId={navigation.activeStep?.id}
          onSelectStep={handleSelectStep}
        />
      }
      metadata={<PreviewMetadataPanel run={run} />}
      reviewSlot={reviewSlot}
      report={<PreviewRunReportPanel report={run.report} />}
    />
  );
}
