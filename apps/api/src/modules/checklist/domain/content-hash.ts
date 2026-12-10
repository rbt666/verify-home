import { createHash } from "node:crypto";

import type { ChecklistItemInput } from "@verify-home/shared";

/**
 * 条目内容指纹。清单重推时按 key 匹配旧结果，但如果动作或期望被改写，
 * 之前那句「已通过」验的就不是同一件事了，必须让结果失效。
 * 只覆盖影响验收结论的字段：标题、路径、各字段行、是否要求截图。
 */
export function computeItemContentHash(item: ChecklistItemInput): string {
  const canonical = JSON.stringify({
    title: item.title,
    path: item.path ?? null,
    needsScreenshot: item.needsScreenshot,
    fields: item.fields.map((field) => [field.label, field.text, field.tone ?? ""])
  });

  return createHash("sha256").update(canonical, "utf8").digest("hex");
}
