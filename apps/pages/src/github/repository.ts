import type { FetchLike } from "../../../web/src/lib/api-client/client";

const API = "https://api.github.com";

export class GitHubError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "GitHubError";
  }
}

export interface RepositoryFile {
  readonly text: string;
  readonly sha: string;
}

/** Files of one GitHub repository. The token goes to api.github.com and nowhere else. */
export class GitHubRepository {
  private writes: Promise<unknown> = Promise.resolve();

  constructor(
    readonly name: string,
    private readonly token: string,
    private readonly fetchImpl: FetchLike = (input, init) => fetch(input, init)
  ) {}

  async info(): Promise<{ readonly private: boolean }> {
    return (await this.request("")).json();
  }

  /** Stores an object that no commit refers to, which proves write access without changing a file. */
  async checkWriteAccess(): Promise<void> {
    await this.request("/git/blobs", { method: "POST", body: JSON.stringify({ content: "verify-home", encoding: "utf-8" }) });
  }

  async head(): Promise<{ name: string; oid: string }> {
    const [owner, name] = this.name.split("/");
    const data = await this.graphql<{
      repository: { defaultBranchRef: { name: string; target: { oid: string } } | null } | null;
    }>("query($owner:String!,$name:String!){repository(owner:$owner,name:$name){defaultBranchRef{name target{oid}}}}", { owner, name });
    const branch = data.repository?.defaultBranchRef;
    if (!branch) throw new GitHubError(404, "No default branch");
    return { name: branch.name, oid: branch.target.oid };
  }

  /** Publish both files or neither. A concurrent push invalidates expectedHeadOid. */
  async commit(head: { name: string; oid: string }, message: string, files: Record<string, string>): Promise<void> {
    const additions = await Promise.all(Object.entries(files).map(async ([path, text]) => ({ path, contents: await toBase64(text) })));
    const data = await this.graphql<{ createCommitOnBranch: { commit: { oid: string } } | null }>(
      "mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}",
      { input: {
        branch: { repositoryNameWithOwner: this.name, branchName: head.name },
        expectedHeadOid: head.oid, message: { headline: message }, fileChanges: { additions }
      } }
    );
    if (!data.createCommitOnBranch?.commit?.oid) throw new GitHubError(502, "Missing commit");
  }

  private async graphql<T>(query: string, variables: object): Promise<T> {
    const response = await this.fetchImpl(`${API}/graphql`, {
      method: "POST", headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables })
    });
    const body = await response.json() as { data?: T; errors?: { type?: string; message: string }[]; message?: string };
    const error = body.errors?.[0];
    if (!response.ok || error || !body.data) {
      const status = error?.type === "STALE_DATA" ? 409 : response.ok ? 502 : response.status;
      throw new GitHubError(status, error?.message ?? body.message ?? "GitHub request failed");
    }
    return body.data;
  }

  async read(path: string, ref?: string): Promise<RepositoryFile | undefined> {
    const response = await this.find(path, undefined, ref);
    if (response === undefined) return undefined;
    const { content, sha } = (await response.json()) as { content: string; sha: string };
    const bytes = Uint8Array.from(atob(content.replace(/\s/gu, "")), (char) => char.charCodeAt(0));
    return { text: new TextDecoder().decode(bytes), sha };
  }

  async readBlob(path: string): Promise<Blob | undefined> {
    return (await this.find(path, "application/vnd.github.raw+json"))?.blob();
  }

  async listFolders(path: string): Promise<string[]> {
    const entries = (await (await this.find(path))?.json()) as { name: string; type: string }[] | undefined;
    return (entries ?? []).filter((entry) => entry.type === "dir").map((entry) => entry.name);
  }

  /** Pass the sha of the version being replaced; GitHub answers 409 when the file changed since. */
  async write(path: string, content: Blob | string, message: string, sha?: string): Promise<string> {
    const body = JSON.stringify({ message, content: await toBase64(content), ...(sha !== undefined ? { sha } : {}) });
    const response = await this.change(path, { method: "PUT", body }, sha);
    return ((await response.json()) as { content: { sha: string } }).content.sha;
  }

  async remove(path: string, sha: string, message: string): Promise<void> {
    try {
      await this.change(path, { method: "DELETE", body: JSON.stringify({ message, sha }) }, sha);
    } catch (error) {
      if (!(error instanceof GitHubError && error.status === 404)) throw error;
    }
  }

  /** One write at a time, because every commit moves the branch. */
  private change(path: string, init: RequestInit, sha: string | undefined): Promise<Response> {
    const run = async () => {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await this.request(contents(path), init);
        } catch (error) {
          // GitHub also answers 409 when an unrelated commit, such as a push by the agent, got in between.
          const unrelated =
            error instanceof GitHubError && error.status === 409 && attempt < 4 && (await this.read(path))?.sha === sha;
          if (!unrelated) throw error;
        }
      }
    };
    const result = this.writes.then(run, run);
    this.writes = result.catch(() => undefined);
    return result;
  }

  private async find(path: string, accept?: string, ref?: string): Promise<Response | undefined> {
    try {
      return await this.request(contents(path) + (ref ? `?ref=${encodeURIComponent(ref)}` : ""), {}, accept);
    } catch (error) {
      if (error instanceof GitHubError && error.status === 404) return undefined;
      throw error;
    }
  }

  private async request(path: string, init: RequestInit = {}, accept = "application/vnd.github+json"): Promise<Response> {
    const response = await this.fetchImpl(`${API}/repos/${this.name}${path}`, {
      ...init,
      // GitHub lets browsers reuse an answer for a minute, which would hide a new round.
      cache: "no-store",
      headers: { Accept: accept, Authorization: `Bearer ${this.token}`, "X-GitHub-Api-Version": "2022-11-28" }
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      throw new GitHubError(response.status, body.message ?? `HTTP ${response.status}`);
    }
    return response;
  }
}

function contents(path: string): string {
  return `/contents/${path.split("/").map(encodeURIComponent).join("/")}`;
}

async function toBase64(content: Blob | string): Promise<string> {
  const bytes = new Uint8Array(await new Blob([content]).arrayBuffer());
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}
