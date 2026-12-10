"use client";

import { isApiError, isShareLinkExpiredError } from "../../../lib/api-client/errors";
import { LoadingState } from "../../../components/feedback/loading-state";
import { PreviewPageLayout } from "../../../components/layout/preview-page-layout";
import { PreviewHeader } from "../../preview-run/components/preview-header";
import { PreviewMetadataPanel } from "../../preview-run/components/preview-metadata-panel";
import { PreviewRunReportPanel } from "../../preview-run/components/preview-run-report-panel";
import { PreviewTimeline } from "../../preview-run/components/preview-timeline";
import { ScreenshotViewer } from "../../preview-run/components/screenshot-viewer";
import { useStepNavigation } from "../../preview-run/hooks/use-step-navigation";
import { ShareExpiredState } from "./share-expired-state";
import { ShareInvalidState } from "./share-invalid-state";
import { useSharedPreview } from "../hooks/use-shared-preview";
import type { SharedPreview } from "../types";
import { useT } from "../../../lib/i18n";

export function SharedPreviewPage({ shareToken }: { readonly shareToken: string }) {
  const t = useT();
  const state = useSharedPreview(shareToken);

  if (state.status === "idle" || state.status === "loading") {
    return <LoadingState message={t("正在加载分享预览", "Loading shared run")} />;
  }

  if (state.status === "error") {
    if (isShareLinkExpiredError(state.error)) {
      return <ShareExpiredState />;
    }
    if (isApiError(state.error) && (state.error.status === 401 || state.error.status === 403)) {
      return <ShareInvalidState />;
    }
    return <ShareInvalidState />;
  }

  return <LoadedSharedPreviewPage run={state.data} />;
}

function LoadedSharedPreviewPage({ run }: { readonly run: SharedPreview }) {
  const navigation = useStepNavigation(run.steps);

  return (
    <PreviewPageLayout
      header={<PreviewHeader run={run} />}
      viewer={<ScreenshotViewer step={navigation.activeStep} />}
      timeline={
        <PreviewTimeline
          steps={navigation.orderedSteps}
          activeStepId={navigation.activeStep?.id}
          onSelectStep={navigation.setActiveStepId}
        />
      }
      metadata={<PreviewMetadataPanel run={run} />}
      report={<PreviewRunReportPanel report={run.report} />}
    />
  );
}
