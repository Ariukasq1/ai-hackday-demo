export interface PageParams {
  page: number;
  pageSize: number;
}

export interface PageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export function parsePageParams(
  query: Record<string, unknown>,
  defaults: PageParams = { page: 1, pageSize: 5 },
): PageParams {
  const pageRaw = Number(query.page);
  const sizeRaw = Number(query.pageSize);
  const page =
    Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : defaults.page;
  const pageSize =
    Number.isFinite(sizeRaw) && sizeRaw >= 1
      ? Math.min(50, Math.floor(sizeRaw))
      : defaults.pageSize;
  return { page, pageSize };
}

export function paginate<T>(items: T[], params: PageParams): PageResult<T> {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / params.pageSize) || 1);
  const page = Math.min(params.page, totalPages);
  const start = (page - 1) * params.pageSize;
  const sliced = items.slice(start, start + params.pageSize);

  return {
    items: sliced,
    page,
    pageSize: params.pageSize,
    total,
    totalPages: total === 0 ? 0 : totalPages,
    hasPrev: page > 1 && total > 0,
    hasNext: total > 0 && page < totalPages,
  };
}
