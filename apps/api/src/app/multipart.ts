import Busboy from "busboy";
import type { IncomingMessage } from "node:http";
import { ApiErrorCode } from "@verify-home/shared";

import type { PreviewRunUploadFile } from "../modules/preview-run/application/services/index.js";
import { HttpError } from "./http-utils.js";

export interface ParsedMultipartUpload {
  readonly fields: ReadonlyMap<string, string>;
  readonly files: readonly PreviewRunUploadFile[];
}

export function parseMultipartRequest(
  request: IncomingMessage,
  limits: { readonly fileSize?: number; readonly files?: number; readonly fieldSize?: number } = {}
): Promise<ParsedMultipartUpload> {
  const contentType = request.headers["content-type"];
  if (typeof contentType !== "string" || !contentType.includes("multipart/form-data")) {
    return Promise.reject(
      new HttpError({
        status: 415,
        code: ApiErrorCode.UnsupportedMediaType,
        message: "Content-Type must be multipart/form-data"
      })
    );
  }

  return new Promise((resolve, reject) => {
    const fields = new Map<string, string>();
    const files: PreviewRunUploadFile[] = [];
    const busboy = Busboy({
      headers: request.headers,
      limits: {
        fields: 10,
        parts: (limits.files ?? 100) + 10,
        fileSize: limits.fileSize ?? 10 * 1024 * 1024,
        files: limits.files ?? 100,
        fieldSize: limits.fieldSize ?? 4 * 1024 * 1024
      }
    });

    busboy.on("field", (name, value, info) => {
      if (info.valueTruncated) {
        reject(
          new HttpError({
            status: 413,
            code: ApiErrorCode.PayloadTooLarge,
            message: `Field ${name} exceeds multipart field size limit`
          })
        );
        return;
      }
      fields.set(name, value);
    });

    busboy.on("file", (name, stream, info) => {
      void name;
      const chunks: Buffer[] = [];
      stream.on("data", (chunk: Buffer) => chunks.push(chunk));
      stream.on("limit", () => {
        reject(
          new HttpError({
            status: 413,
            code: ApiErrorCode.PayloadTooLarge,
            message: `File ${info.filename} exceeds upload size limit`
          })
        );
        stream.resume();
      });
      stream.on("error", reject);
      stream.on("end", () => {
        files.push({
          filename: info.filename,
          contentType: info.mimeType,
          body: Buffer.concat(chunks)
        });
      });
    });

    busboy.on("fieldsLimit", () => reject(new HttpError({status:413,code:ApiErrorCode.PayloadTooLarge,message:"Too many fields"})));
    busboy.on("partsLimit", () => reject(new HttpError({status:413,code:ApiErrorCode.PayloadTooLarge,message:"Too many parts"})));
    busboy.on("filesLimit", () => reject(new HttpError({status:413,code:ApiErrorCode.PayloadTooLarge,message:"Too many files"})));
    busboy.on("error", reject);
    busboy.on("finish", () => resolve({ fields, files }));
    request.pipe(busboy);
  });
}
