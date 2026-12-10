"use client";

import { createContext, useCallback, useContext, useState } from "react";

import { LOCALE_COOKIE, type Locale } from "./locale";

export type Translate = (zh: string, en: string) => string;

const LocaleContext = createContext<{ readonly locale: Locale; readonly setLocale: (locale: Locale) => void }>({
  locale: "zh",
  setLocale: () => undefined
});

export function LocaleProvider({ initialLocale, children }: {
  readonly initialLocale: Locale;
  readonly children: React.ReactNode;
}) {
  const [locale, setState] = useState(initialLocale);
  const setLocale = useCallback((next: Locale) => {
    // 不刷新页面：首次设置页上只显示一次的 token 不能因为切换语言而丢失。
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
    setState(next);
  }, []);
  return <LocaleContext.Provider value={{ locale, setLocale }}>{children}</LocaleContext.Provider>;
}

/** 组件里的文案：`t("中文", "English")`，两种语言写在一起，缺一种就无法编译。 */
export function useT(): Translate {
  const { locale } = useContext(LocaleContext);
  return (zh, en) => (locale === "zh" ? zh : en);
}

export function LanguageSwitch() {
  const { locale, setLocale } = useContext(LocaleContext);
  const next = locale === "zh" ? "en" : "zh";
  return (
    <button className="language-switch" type="button" lang={next === "zh" ? "zh-CN" : "en"} onClick={() => setLocale(next)}>
      {next === "zh" ? "中文" : "English"}
    </button>
  );
}
