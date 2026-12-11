import type { ChecklistField, ChecklistRisk } from "@verify-home/shared";

import type { Locale } from "../../../web/src/lib/locale";

/** The item that covers the bug planted in the demo shop. */
export const BUG_KEY = "double-click";

interface DemoGroup {
  readonly key: string;
  readonly title: string;
  readonly risk: ChecklistRisk;
  readonly items: readonly { readonly key: string; readonly title: string; readonly fields: ChecklistField[] }[];
}

export function demoGroups(locale: Locale, round: number, reopened: (key: string) => boolean): DemoGroup[] {
  const pick = (zh: string, en: string) => (locale === "zh" ? zh : en);
  const item = (key: string, title: string, action: string, expected: string, report: string) => ({
    key,
    title,
    fields: [
      ...(reopened(key)
        ? [
            {
              label: pick(`第 ${round} 轮`, `Round ${round}`),
              text:
                key === BUG_KEY
                  ? pick("已修复：点一次后按钮会停用，直到下单完成。请再试一次。", "Fixed: the button is disabled after the first click until the order is placed. Please try again.")
                  : pick("重新打开，请再看一次。（演示里没有改动这一项）", "Reopened, please look again. (The demo does not change this one.)")
            }
          ]
        : []),
      { label: pick("动作", "Action"), text: action },
      { label: pick("期望", "Expected"), text: expected, tone: "expect" as const },
      { label: pick("失败给我", "If it fails"), text: report, tone: "fail" as const }
    ]
  });

  return [
    {
      key: "money",
      title: pick("资金与数据", "Money and data"),
      risk: "crit",
      items: [
        item(
          BUG_KEY,
          pick("连点两次“支付”只下一单", "Double-clicking Pay places one order"),
          pick("在小商店里快速连点两次“支付”。", "Double-click Pay in the demo shop."),
          pick("订单列表里只多出一个订单。", "One new order in the list."),
          pick("多出来的订单号，或一张截图。", "The extra order number, or a screenshot.")
        ),
        item(
          "coupon",
          pick("优惠码只减一次", "The coupon applies once"),
          pick("输入 SAVE10，点两次“使用”。", "Enter SAVE10 and press Apply twice."),
          pick("总价从 ¥39 变成 ¥29，不会继续减。", "The total goes from $39 to $29 and stays there."),
          pick("你看到的总价。", "The total you see.")
        )
      ]
    },
    {
      key: "experience",
      title: pick("体验", "Experience"),
      risk: "calm",
      items: [
        item(
          "message",
          pick("下单后知道发生了什么", "It is clear what happened after paying"),
          pick("下单后看一眼提示文字。", "Read the message after placing an order."),
          pick("不用猜就知道付款成功了。", "You know the payment worked without guessing."),
          pick("哪句话让你困惑。", "The words that confused you.")
        )
      ]
    }
  ];
}

/** The page under review. It runs in a sandboxed frame, as published previews do. */
export function shopHtml(locale: Locale, fixed: boolean): string {
  const pick = (zh: string, en: string) => (locale === "zh" ? zh : en);
  const currency = pick("¥", "$");
  return `<!doctype html><html lang="${pick("zh-CN", "en")}"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<style>
*{box-sizing:border-box}body{margin:0;padding:18px;font:15px/1.5 ui-sans-serif,system-ui,sans-serif;color:#182026}
.row{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}
b{font-size:22px}input{min-width:0;flex:1;padding:9px;font:inherit;font-size:16px;border:1px solid #aebbc2;border-radius:6px}
button{padding:10px 14px;font:inherit;border:1px solid #aebbc2;border-radius:6px;background:#fff;cursor:pointer;touch-action:manipulation}
#pay{width:100%;padding:13px;border:0;background:#182026;color:#fff;font-weight:700}#pay:disabled{opacity:.5}
#message{min-height:24px;margin:12px 0 4px;color:#1f7a4d;font-weight:700}ul{margin:0;padding:0;list-style:none}li{padding:6px 0;border-top:1px solid #d7dee2}
</style>
<div class="row"><span>☕ ${pick("手冲咖啡壶", "Pour-over coffee maker")}</span><b id="total">${currency}39</b></div>
<div class="row"><input id="code" aria-label="${pick("优惠码", "Coupon")}" placeholder="${pick("优惠码", "Coupon")}" autocomplete="off"><button id="apply">${pick("使用", "Apply")}</button></div>
<button id="pay">${pick("支付", "Pay")}</button>
<p id="message" role="status"></p><ul id="orders" aria-label="${pick("订单", "Orders")}"></ul>
<script>
var total=39,next=1001,$=function(id){return document.getElementById(id)};
$("apply").onclick=function(){if($("code").value.trim().toUpperCase()==="SAVE10"){total=29;$("total").textContent="${currency}"+total}};
$("pay").onclick=function(){${fixed ? '$("pay").disabled=true;' : ""}
setTimeout(function(){var li=document.createElement("li");li.textContent="${pick("订单", "Order")} #"+(next++)+" · ${currency}"+total;
$("orders").prepend(li);$("message").textContent="${pick("付款成功，我们会尽快发货。", "Payment received. Your order is on its way.")}";$("pay").disabled=false},500)};
</script></html>`;
}
