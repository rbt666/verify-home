export const AssetStatus = {
  Uploaded: "uploaded",
  Verified: "verified",
  Rejected: "rejected",
  Deleted: "deleted"
} as const;

export type AssetStatus = (typeof AssetStatus)[keyof typeof AssetStatus];

export const AssetStatusValues = [
  AssetStatus.Uploaded,
  AssetStatus.Verified,
  AssetStatus.Rejected,
  AssetStatus.Deleted
] as const satisfies readonly AssetStatus[];
