export interface InspectImageInput {
  body: Uint8Array;
  contentType: string;
}

export interface ImageInfo {
  width?: number;
  height?: number;
}

export interface ImageInspector {
  inspect(input: InspectImageInput): Promise<ImageInfo>;
}
