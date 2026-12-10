export type Locale = "zh" | "en";

export const LOCALE_COOKIE = "verify_home_locale";

/** 用户选过的语言优先；否则取浏览器偏好里最靠前的中文或英文，都没有时用英文。 */
export function resolveLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (cookie === "zh" || cookie === "en") {
    return cookie;
  }
  const preferred = (acceptLanguage ?? "")
    .split(",")
    .map((entry) => entry.trim().slice(0, 2).toLowerCase())
    .find((language) => language === "zh" || language === "en");
  return preferred === "zh" ? "zh" : "en";
}

/** 供组件之外的代码使用（错误信息、日期格式）。它们只在浏览器取到数据后才运行。 */
export function currentLocale(): Locale {
  return typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "zh";
}

export function translate(zh: string, en: string): string {
  return currentLocale() === "zh" ? zh : en;
}
