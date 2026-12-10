export interface HashService {
  sha256(input: Uint8Array): Promise<string>;
}
