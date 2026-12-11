import { createRoot } from "react-dom/client";

import { LocaleProvider } from "../../web/src/lib/i18n";
import { LOCALE_COOKIE, resolveLocale } from "../../web/src/lib/locale";
import "../../web/src/app/globals.css";
import { App } from "./app";
import "./pages.css";

const cookie = document.cookie
  .split("; ")
  .find((entry) => entry.startsWith(`${LOCALE_COOKIE}=`))
  ?.split("=")[1];
const locale = resolveLocale(cookie, navigator.languages.join(","));
document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";

createRoot(document.getElementById("root")!).render(
  <LocaleProvider initialLocale={locale}>
    <App />
  </LocaleProvider>
);
