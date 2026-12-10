import type { Metadata } from "next";

import { AppShell } from "../components/layout/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "verify-home",
  description: "Preview acceptance workspace"
};

export default function RootLayout({ children }: { readonly children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
