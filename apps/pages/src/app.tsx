import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import { ChecklistPage } from "../../web/src/features/checklist/components/checklist-page";
import { createApiClient } from "../../web/src/lib/api-client/client";
import { LanguageSwitch, useT } from "../../web/src/lib/i18n";
import type { Locale } from "../../web/src/lib/locale";
import { BUG_KEY, shopHtml } from "./demo-content";
import { DemoStore } from "./demo-store";

const REPOSITORY = "https://github.com/rbt666/verify-home";

export function App() {
  const t = useT();
  const locale = t("zh", "en") as Locale;
  const store = useMemo(() => new DemoStore(), []);
  store.locale = locale;
  useSyncExternalStore(store.subscribe, () => store.revision);
  const client = useMemo(
    () => createApiClient({ baseUrl: "https://demo.invalid", fetchImpl: store.fetch }),
    [store]
  );
  const checklist = useRef<HTMLDivElement>(null);
  const shop = useMemo(() => shopHtml(locale, store.round > 1), [locale, store.round, store]);

  function nextRound() {
    store.startNextRound();
    checklist.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="demo">
      <header className="demo-bar">
        <a className="demo-bar__name" href={REPOSITORY}>verify-home</a>
        <span className="demo-bar__links">
          <a href={REPOSITORY}>GitHub</a>
          <LanguageSwitch />
        </span>
      </header>

      <section className="demo-intro">
        <h1>{t("Agent 说“做完了”，你来验收。", "Your coding agent says it's done. You check.")}</h1>
        <p>
          {t(
            "它刚做好一个小商店，测试全过，但里面藏着一个问题。照着验收单试一遍，大约 30 秒。",
            "It just built a small shop. All tests pass, yet one bug slipped through. Follow the checklist and find it. Takes about 30 seconds."
          )}
        </p>
      </section>

      <div className="demo-columns" ref={checklist}>
        <section className="demo-shop" aria-label={t("小商店", "Demo shop")}>
          <h2>{t("要验收的页面", "The page to check")}</h2>
          <iframe key={`${store.round}-${locale}`} title={t("小商店", "Demo shop")} sandbox="allow-scripts" srcDoc={shop} />
        </section>
        <section className="demo-checklist" aria-label={t("验收单", "Checklist")}>
          <ChecklistPage
            key={`${store.round}-${locale}`}
            projectSlug="demo"
            slug="checkout"
            client={client}
            showFeedbackUrl={false}
          />
          {store.submitted ? <AgentView store={store} onNextRound={nextRound} /> : null}
        </section>
      </div>

      <footer className="demo-footer">
        {t(
          "这是演示：数据只在这个页面里，不会上传，刷新就清空。",
          "This is a demo. Everything stays in this page, nothing is uploaded, and a refresh clears it."
        )}
      </footer>
    </div>
  );
}

function AgentView({ store, onNextRound }: { readonly store: DemoStore; readonly onNextRound: () => void }) {
  const t = useT();
  const panel = useRef<HTMLElement>(null);
  const feedback = store.feedback();
  const missedBug = store.round === 1 && store.statusOf(BUG_KEY) === "passed";

  useEffect(() => {
    panel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);

  return (
    <section className="surface panel demo-agent" ref={panel} aria-label={t("Agent 收到的结果", "What the agent receives")}>
      <h2>{t("Agent 收到的结果", "What the agent receives")}</h2>
      <pre>{JSON.stringify(feedback, null, 2)}</pre>
      {feedback.counts.failed > 0 ? (
        <>
          <p>
            {t(
              "它知道哪项没通过、为什么、有没有截图，可以直接去修。修好后只重新打开这几项。",
              "It knows what failed, why, and whether there is a screenshot, so it can start fixing. Afterwards only those items are reopened."
            )}
          </p>
          <div>
            <button className="button button--primary" type="button" onClick={onNextRound}>
              {t("看 Agent 修完后的下一轮", "See the next round after the fix")}
            </button>
          </div>
        </>
      ) : missedBug ? (
        <p>
          {t(
            "你把“连点两次”标成了通过。再快速连点两次“支付”，看看订单列表里有几单。",
            "You passed the double-click item. Try double-clicking Pay again and count the orders."
          )}
        </p>
      ) : feedback.counts.pending > 0 ? (
        <p>{t("还有没检查的项，Agent 不会把它们当作通过。", "Some items are unchecked. The agent does not treat those as passed.")}</p>
      ) : (
        <>
          <p>{t("全部处理完，可以放心发布了。想让自己的 Agent 也这样交活？", "All done, safe to release. Want your own agent to hand over work like this?")}</p>
          <div>
            <a className="button button--primary" href={t(`${REPOSITORY}/blob/main/README.zh-CN.md#快速开始`, `${REPOSITORY}#quick-start`)}>
              {t("在自己的机器上安装", "Install it on your machine")}
            </a>
          </div>
        </>
      )}
    </section>
  );
}
