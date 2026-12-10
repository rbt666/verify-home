export interface CleanupOrphansInput {
  olderThan?: Date;
  limit?: number;
}

export interface CleanupOrphansResult {
  scanned: number;
  deleted: number;
  failed: number;
}

export class AssetCleanupService {
  async cleanupOrphans(input: CleanupOrphansInput = {}): Promise<CleanupOrphansResult> {
    void input;

    return {
      scanned: 0,
      deleted: 0,
      failed: 0
    };
  }
}
