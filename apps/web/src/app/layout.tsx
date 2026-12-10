import type { Metadata } from "next";
import { cookies, headers } from "next/headers";

import { AppShell } from "../components/layout/app-shell";
import { LocaleProvider } from "../lib/i18n";
import { LOCALE_COOKIE, resolveLocale } from "../lib/locale";

import "./globals.css";

export const metadata: Metadata = {
  title: "verify-home",
  description: "Acceptance checklists for AI coding agents"
};

export default async function RootLayout({ children }: { readonly children: React.ReactNode }) {
  const locale = resolveLocale(
    (await cookies()).get(LOCALE_COOKIE)?.value,
    (await headers()).get("accept-language")
  );
  return (
    <html lang={locale === "zh" ? "zh-CN" : "en"}>
      <body>
        <LocaleProvider initialLocale={locale}>
          <AppShell>{children}</AppShell>
        </LocaleProvider>
      </body>
    </html>
  );
}
