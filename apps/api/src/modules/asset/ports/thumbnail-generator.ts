export interface GenerateThumbnailInput {
  body: Uint8Array;
  contentType: string;
}

export interface GeneratedThumbnail {
  body: Uint8Array;
  contentType: string;
  byteSize: number;
}

export interface ThumbnailGenerator {
  generate(input: GenerateThumbnailInput): Promise<GeneratedThumbnail | null>;
}

export class NoopThumbnailGenerator implements ThumbnailGenerator {
  async generate(): Promise<GeneratedThumbnail | null> {
    return null;
  }
}
