import type { ApiClient } from "../../lib/api-client/client";
import {
  projectArchiveResponseSchema,
  type ProjectArchiveResponse
} from "./types";

export function listProjects(client: ApiClient): Promise<ProjectArchiveResponse> {
  return client.get("/api/v1/projects", { schema: projectArchiveResponseSchema });
}
