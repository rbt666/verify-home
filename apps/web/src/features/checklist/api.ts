import type { ApiClient } from "../../lib/api-client/client";
import {
  checklistDetailSchema,
  checklistResultSchema,
  checklistScreenshotSchema,
  checklistSubmitResponseSchema,
  type ChecklistDetail,
  type ChecklistResult,
  type ChecklistScreenshot,
  type ChecklistSubmitResponse,
  type UpdateChecklistResultInput
} from "./types";

export function getChecklist(
  client: ApiClient,
  projectSlug: string,
  slug: string
): Promise<ChecklistDetail> {
  return client.get(checklistPath(projectSlug, slug), { schema: checklistDetailSchema });
}

export function updateChecklistResult(
  client: ApiClient,
  itemId: string,
  input: UpdateChecklistResultInput
): Promise<ChecklistResult> {
  return client.request(`/api/v1/checklist-items/${encodeURIComponent(itemId)}/result`, {
    method: "PATCH",
    body: input,
    schema: checklistResultSchema
  });
}

export function uploadChecklistScreenshot(
  client: ApiClient,
  itemId: string,
  file: File
): Promise<ChecklistScreenshot> {
  const form = new FormData();
  form.append("file", file);
  return client.post(
    `/api/v1/checklist-items/${encodeURIComponent(itemId)}/screenshots`,
    form,
    { schema: checklistScreenshotSchema }
  );
}

export function deleteChecklistScreenshot(
  client: ApiClient,
  assetId: string
): Promise<void> {
  return client.request(`/api/v1/checklist-screenshots/${encodeURIComponent(assetId)}`, {
    method: "DELETE"
  });
}

export function submitChecklist(
  client: ApiClient,
  projectSlug: string,
  slug: string,
  roundId: string | undefined
): Promise<ChecklistSubmitResponse> {
  return client.post(`${checklistPath(projectSlug, slug)}/submit`, { roundId }, {
    schema: checklistSubmitResponseSchema
  });
}

export function checklistFeedbackPath(projectSlug: string, slug: string): string {
  return `${checklistPath(projectSlug, slug)}/feedback`;
}

function checklistPath(projectSlug: string, slug: string): string {
  return `/api/v1/projects/${encodeURIComponent(projectSlug)}/checklists/${encodeURIComponent(slug)}`;
}
