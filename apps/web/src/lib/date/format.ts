export function formatDateTime(value: string | Date | undefined, locale = "zh-CN"): string {
  if (value === undefined) {
    return "未知时间";
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "无效时间";
  }

  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export function formatDurationMs(value: number | undefined): string {
  if (value === undefined) {
    return "未知耗时";
  }
  if (value < 1000) {
    return `${value}ms`;
  }
  return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}s`;
}

export function formatBytes(value: number | undefined): string {
  if (value === undefined) {
    return "未知大小";
  }

  const units = ["B", "KB", "MB", "GB"] as const;
  let size = value;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}
