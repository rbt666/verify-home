import { PreviewRunListPage } from "../../../../features/preview-run";
import type {
  PreviewRunListFilter,
  PreviewRunListFilter as Filter
} from "../../../../features/preview-run/types";

interface RouteProps {
  readonly params: Promise<{
    readonly projectSlug: string;
  }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ProjectPreviewRunsRoute({ params, searchParams }: RouteProps) {
  const { projectSlug } = await params;
  const query = await searchParams;
  const filter = buildFilter(projectSlug, query);

  return <PreviewRunListPage filter={filter} />;
}

function buildFilter(
  projectSlug: string,
  query: Record<string, string | string[] | undefined>
): PreviewRunListFilter {
  const filter: MutableFilter = { projectSlug };
  assignIfPresent(filter, "requirementKey", firstValue(query.requirementKey));
  assignIfPresent(filter, "environment", firstValue(query.environment) as Filter["environment"]);
  assignIfPresent(filter, "reviewStatus", firstValue(query.reviewStatus) as Filter["reviewStatus"]);
  assignIfPresent(filter, "sourceType", firstValue(query.sourceType) as Filter["sourceType"]);
  assignIfPresent(filter, "branch", firstValue(query.branch));
  assignIfPresent(filter, "commitSha", firstValue(query.commitSha));
  assignIfPresent(filter, "createdFrom", firstValue(query.createdFrom));
  assignIfPresent(filter, "createdTo", firstValue(query.createdTo));
  assignIfPresent(filter, "page", toPositiveInt(firstValue(query.page)));
  assignIfPresent(filter, "pageSize", toPositiveInt(firstValue(query.pageSize)));
  return filter;
}

type MutableFilter = {
  -readonly [TKey in keyof PreviewRunListFilter]: PreviewRunListFilter[TKey];
};

function assignIfPresent<TKey extends keyof PreviewRunListFilter>(
  filter: MutableFilter,
  key: TKey,
  value: PreviewRunListFilter[TKey] | undefined
): void {
  if (value !== undefined) {
    filter[key] = value;
  }
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function toPositiveInt(value: string | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}
