import { currentLocale, translate } from "../locale";

export function formatDateTime(value: string | Date | undefined): string {
  if (value === undefined) {
    return translate("未知时间", "Unknown time");
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return translate("无效时间", "Invalid time");
  }

  const english = currentLocale() === "en";
  return new Intl.DateTimeFormat(english ? "en-US" : "zh-CN", {
    year: "numeric",
    month: english ? "short" : "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export function formatDurationMs(value: number | undefined): string {
  if (value === undefined) {
    return translate("未知耗时", "Unknown duration");
  }
  if (value < 1000) {
    return `${value}ms`;
  }
  return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}s`;
}

export function formatBytes(value: number | undefined): string {
  if (value === undefined) {
    return translate("未知大小", "Unknown size");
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
