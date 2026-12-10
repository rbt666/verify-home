export type PreviewStepMetadataPrimitive = string | number | boolean | null;
export type PreviewStepMetadataValue =
  | PreviewStepMetadataPrimitive
  | PreviewStepMetadataObject
  | PreviewStepMetadataValue[];

export interface PreviewStepMetadataObject {
  readonly [key: string]: PreviewStepMetadataValue;
}
