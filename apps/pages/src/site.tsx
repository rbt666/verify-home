import type { ReactNode } from "react";

import { LanguageSwitch, useT } from "../../web/src/lib/i18n";

export const REPOSITORY = "https://github.com/rbt666/verify-home";

export function TopBar({ children }: { readonly children?: ReactNode }) {
  const t = useT();
  return (
    <header className="demo-bar">
      <a className="demo-bar__name" href="#/">verify-home</a>
      <span className="demo-bar__links">
        {children ?? (
          <>
            <a href="#/connect">{t("用自己的仓库", "Use your repository")}</a>
            <a href={REPOSITORY}>GitHub</a>
          </>
        )}
        <LanguageSwitch />
      </span>
    </header>
  );
}
