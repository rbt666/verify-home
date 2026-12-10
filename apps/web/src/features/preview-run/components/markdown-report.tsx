"use client";

/**
 * 正文来自第三方 agent，是不可信输入。两道防线：
 *
 * 1. 刻意**不**引入 `rehype-raw`。没有它，markdown 源码里的 `<script>`、
 *    `<img onerror>`、`<a href>` 只会停在惰性的 `raw` hast 节点上，再由
 *    `rehype-sanitize` 整个丢掉（不是降级成可见文本，是直接消失）。
 * 2. URL 走 react-markdown 内置的 `defaultUrlTransform`，配合 sanitize 的协议
 *    白名单，`javascript:` / `data:` 的 href 与 src 会被清成空属性。
 *
 * sanitize 用默认 schema 就够了，不要再放宽：表格列对齐在 hast 上是 `align`
 * 属性（默认白名单已放行），DOM 上那个 `style="text-align:left"` 是
 * `hast-util-to-jsx-runtime` 在 sanitize **之后**只为 th/td 合成的，所以额外放行
 * `style` 对对齐毫无帮助，只会白白扩大白名单。
 */

import ReactMarkdown, { type Components, type Options as MarkdownOptions } from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";

import styles from "./markdown-report.module.css";

/** 报告里的外链和图片指向任意第三方主机，不能把登录用户的 Referer / IP 带过去。 */
const components: Components = {
  a: ({ node, ...props }) => <a {...props} target="_blank" rel="noreferrer noopener" />,
  img: ({ node, ...props }) => <img {...props} loading="lazy" referrerPolicy="no-referrer" />
};

const remarkPlugins: MarkdownOptions["remarkPlugins"] = [remarkGfm];
const rehypePlugins: MarkdownOptions["rehypePlugins"] = [rehypeSanitize];

export function MarkdownReport({ markdown }: { readonly markdown: string }) {
  return (
    <div className={styles.report}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={components}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
