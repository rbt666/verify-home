import { UploadStatus } from "@verify-home/shared";

import type { PreviewRun } from "../../domain/entities.js";
import { PreviewRunNotFoundError } from "../../domain/errors.js";
import { UploadStatusPolicy } from "../../domain/policies.js";
import type {
  Clock,
  PreviewRunRepository
} from "../../ports/repositories.js";

export interface PreviewRunStateServiceDependencies {
  readonly previewRuns: PreviewRunRepository;
  readonly clock: Clock;
}

export class PreviewRunStateService {
  private readonly previewRuns: PreviewRunRepository;
  private readonly clock: Clock;

  public constructor(dependencies: PreviewRunStateServiceDependencies) {
    this.previewRuns = dependencies.previewRuns;
    this.clock = dependencies.clock;
  }

  public async markReady(runId: string): Promise<PreviewRun> {
    return this.transition(runId, UploadStatus.Ready);
  }

  public async markFailed(runId: string, reason: string): Promise<PreviewRun> {
    return this.transition(runId, UploadStatus.Failed, reason);
  }

  private async transition(
    runId: string,
    nextStatus: UploadStatus,
    summary?: string
  ): Promise<PreviewRun> {
    const run = await this.previewRuns.findById(runId);
    if (run === null) {
      throw new PreviewRunNotFoundError(runId);
    }

    UploadStatusPolicy.assertCanTransition(run.uploadStatus, nextStatus);

    const updated = await this.previewRuns.updateUploadStatus(
      runId,
      nextStatus,
      this.clock.now(),
      summary
    );

    if (updated === null) {
      throw new PreviewRunNotFoundError(runId);
    }

    return updated;
  }
}
