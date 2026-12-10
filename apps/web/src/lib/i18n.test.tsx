import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen } from "@testing-library/react";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";

import { LanguageSwitch, LocaleProvider, useT } from "./i18n";
import { resolveLocale, translate } from "./locale";

function Greeting() {
  const t = useT();
  return <p>{t("你好", "Hello")}</p>;
}

afterEach(() => {
  document.documentElement.lang = "";
});

describe("resolveLocale", () => {
  it.each([
    ["en", "zh-CN,zh;q=0.9", "en"],
    [undefined, "zh-CN,zh;q=0.9,en;q=0.8", "zh"],
    [undefined, "en-US,en;q=0.9,zh;q=0.8", "en"],
    [undefined, "ja-JP,ja;q=0.9,zh-TW;q=0.8", "zh"],
    [undefined, "fr-FR", "en"],
    ["bogus", null, "en"]
  ] as const)("cookie %s and Accept-Language %s give %s", (cookie, header, expected) => {
    expect(resolveLocale(cookie, header)).toBe(expected);
  });
});

describe("LanguageSwitch", () => {
  it("switches every text in place and remembers the choice", () => {
    render(<LocaleProvider initialLocale="zh"><LanguageSwitch /><Greeting /></LocaleProvider>);
    fireEvent.click(screen.getByRole("button", { name: "English" }));

    expect(screen.getByText("Hello")).toBeInTheDocument();
    expect(translate("中", "en")).toBe("en");
    expect(document.cookie).toContain("verify_home_locale=en");
    expect(screen.getByRole("button", { name: "中文" })).toBeInTheDocument();
  });
});

describe("interface text", () => {
  it("never shows Chinese without an English counterpart", () => {
    const root = join(process.cwd(), "src");
    const missing: string[] = [];
    for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/u.test(file) || /\.test\./u.test(file) || file === join("lib", "i18n.tsx")) continue;
      const source = ts.createSourceFile(file, readFileSync(join(root, file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node) && ["t", "translate"].includes(node.expression.getText())) return;
        if ((ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateExpression(node)) && /\p{Script=Han}/u.test(node.getText())) {
          missing.push(`${file}: ${node.getText().trim()}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(missing).toEqual([]);
  });
});
