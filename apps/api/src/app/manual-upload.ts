import { ApiErrorCode } from "@verify-home/shared";
import { extname } from "node:path";
import { ScreenshotFilePolicy } from "../modules/asset/domain/screenshot-file-policy.js";
import { HttpError } from "./http-utils.js";

export const MAX_MANUAL_FILE_BYTES = 60 * 1024 * 1024;

const formats = [
  { extensions: [".zip"], type: "application/zip", signatures: ["504b0304", "504b0506"] },
  { extensions: [".7z"], type: "application/x-7z-compressed", signatures: ["377abcaf271c"] },
  { extensions: [".rar"], type: "application/vnd.rar", signatures: ["526172211a0700", "526172211a070100"] },
  { extensions: [".gz", ".tgz"], type: "application/gzip", signatures: ["1f8b08"] },
  { extensions: [".mp4", ".m4v"], type: "video/mp4", offset: 4, signatures: ["66747970"] },
  { extensions: [".mov"], type: "video/quicktime", offset: 4, signatures: ["66747970", "6d6f6f76", "6d646174", "77696465"] },
  { extensions: [".webm"], type: "video/webm", signatures: ["1a45dfa3"] },
  { extensions: [".mkv"], type: "video/x-matroska", signatures: ["1a45dfa3"] }
];

export function manualContentType(filename: string, contentType: string, body: Uint8Array): string {
  const format = formats.find(entry => entry.extensions.includes(extname(filename).toLowerCase()));
  if (!format) return new ScreenshotFilePolicy().validate({ contentType, body }).contentType;
  const offset = format.offset ?? 0;
  const header = Buffer.from(body.subarray(offset, offset + 8)).toString("hex");
  if (!format.signatures.some(signature => header.startsWith(signature))) {
    throw new HttpError({ status: 415, code: ApiErrorCode.UnsupportedMediaType, message: "File signature does not match its extension" });
  }
  return format.type;
}
