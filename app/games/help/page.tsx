"use client";

import { AppShell } from "@/web/components/app-shell";

const SECTIONS: Array<{ title: string; items: string[] }> = [
  {
    title: "主揪：開一個揪團",
    items: [
      "在「我的揪團」按「建立揪團」，填好名稱、日期和幣別。建立後是草稿，只有你看得到。",
      "編輯完成後按「發布揪團」。發布後就不能改回草稿。",
      "到「成員」分頁按「分享到 LINE」，或讓團員掃 QR Code，團員點開就會直接加入。",
    ],
  },
  {
    title: "記帳",
    items: [
      "在「帳單」分頁按右下角的＋新增帳單，選付款人和分攤的人。",
      "均分：勾選要分攤的人。自訂金額：每人填自己的金額，合計要等於總額。",
      "可以拍收據附在帳單上。帳單只有建立的人可以修改或刪除。",
    ],
  },
  {
    title: "結算",
    items: [
      "「結算」分頁會算出每個人應收或應付多少，並列出最少次數的轉帳建議。",
      "均分的金額會在加總全部帳單後才取整數，零頭先由沒付過款的人負擔，每人最多多付 1 元。",
      "系統不記錄是否已經還款，請大家自行轉帳。",
    ],
  },
  {
    title: "主揪管理",
    items: [
      "主揪可以把其他成員設為主揪，一個揪團可以有好幾位主揪。",
      "已有帳單紀錄的成員不能移除或退出；揪團有帳單後也不能刪除或改幣別。",
      "邀請連結外流時，可以「重新產生邀請碼」，舊的連結和 QR Code 會立刻失效。",
    ],
  },
];

/** 使用說明 */
export default function HelpPage() {
  return (
    <AppShell title="使用說明" backHref="/games">
      <div className="space-y-4">
        {SECTIONS.map((section) => (
          <section key={section.title} className="card space-y-2">
            <h2 className="font-semibold">{section.title}</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink/80">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </AppShell>
  );
}
