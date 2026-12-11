export interface Route {
  /** owner/name, missing while nothing is connected yet. */
  readonly repository?: string;
  readonly checklist?: string;
  readonly preview?: string;
}

const REPOSITORY = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/u;

/** Links look like #/owner/name, #/owner/name/checklist and #/owner/name/preview/id. */
export function parseRoute(hash: string): Route | undefined {
  const [owner, name, third, fourth] = hash.replace(/^#?\/?/u, "").split("/");
  if (owner === "connect" && name === undefined) return {};
  const repository = normalizeRepository(`${owner ?? ""}/${name ?? ""}`);
  if (repository === undefined) return undefined;
  if (third === "preview" && fourth && /^[0-9a-f-]+$/u.test(fourth)) return { repository, preview: fourth };
  if (third && /^[a-z0-9][a-z0-9-]*$/u.test(third)) return { repository, checklist: third };
  return { repository };
}

/** Accepts owner/name or the address copied from the browser. */
export function normalizeRepository(input: string): string | undefined {
  const value = input.trim().replace(/^https:\/\/github\.com\//u, "").replace(/(\.git)?\/*$/u, "");
  return REPOSITORY.test(value) ? value : undefined;
}
