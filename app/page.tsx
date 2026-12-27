import type { Metadata } from "next";
import type { ReactNode } from "react";
import QRCode from "qrcode";
import { LIFF_ID } from "@/web/liff";
import "./landing.css";

export const metadata: Metadata = {
  title: "揪團分帳 SplittingGo｜揪人出去玩，帳交給我們算",
  description: "在 LINE 裡就能開揪團、記帳單，旅程結束自動算出誰該轉給誰多少。免下載、免註冊、完全免費。",
  openGraph: {
    title: "揪團分帳 SplittingGo",
    description: "揪人出去玩，帳交給我們算。在 LINE 裡開團、記帳、自動結算。",
    images: ["/apple-icon.png"],
  },
};

/** 官網的「開始」按鈕都開 LIFF App */
const startUrl = `https://liff.line.me/${LIFF_ID}`;

const memberColors = ["#FF6B4A", "#FFB547", "#3FA796", "#7B6CF6", "#E55C9C", "#173A4F"];

const sampleEvents = [
  { tag: "進行中", draft: false, title: "墾丁三天兩夜", place: "屏東 恆春", people: 6, month: "DEC", day: "27", total: "NT$12,480" },
  { tag: "草稿", draft: true, title: "合歡山追雪", place: "南投 仁愛", people: 4, month: "JAN", day: "17", total: "尚無帳單" },
  { tag: "已結束", draft: true, title: "京都賞楓", place: "日本 京都", people: 5, month: "NOV", day: "08", total: "¥186,400" },
];

const sampleTransfers = [
  { from: "芳", fromColor: "#3FA796", to: "明", toColor: "#FF6B4A", amount: "NT$2,080" },
  { from: "傑", fromColor: "#7B6CF6", to: "明", toColor: "#FF6B4A", amount: "NT$1,240" },
  { from: "婷", fromColor: "#E55C9C", to: "華", toColor: "#FFB547", amount: "NT$1,620" },
  { from: "宇", fromColor: "#173A4F", to: "華", toColor: "#FFB547", amount: "NT$460" },
];

const iconProps = { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke: "#FF6B4A", strokeWidth: 2.2, strokeLinecap: "round" } as const;

const features: { title: string; text: string; icon: ReactNode }[] = [
  {
    title: "一鍵開團",
    text: "填好地點與日期就開好一團，每團一張登機證，行程一目了然。",
    icon: (
      <svg {...iconProps}>
        <rect x="4" y="7" width="16" height="13" rx="3" />
        <path d="M9 7V5h6v2M12 11v5M9.5 13.5h5" />
      </svg>
    ),
  },
  {
    title: "LINE 邀朋友",
    text: "直接分享到群組或聊天室，朋友點一下就加入，面對面掃 QR Code 也行。",
    icon: (
      <svg {...iconProps}>
        <circle cx="9" cy="9" r="3" />
        <circle cx="17" cy="11" r="2.5" />
        <path d="M3 19c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5M15 15.5c2.5 0 4.6 1 5.5 3.5" />
      </svg>
    ),
  },
  {
    title: "隨手記帳",
    text: "誰先付、幾個人分，記下來就好，還能附上收據照片，事後不怕對不上。",
    icon: (
      <svg {...iconProps}>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
        <path d="M9 8h6M9 12h6" />
      </svg>
    ),
  },
  {
    title: "自動結算",
    text: "回家前打開結算頁，誰該轉給誰多少直接列出來，零頭也幫你分好。",
    icon: (
      <svg {...iconProps}>
        <path d="M4 8h13l-3-3M20 16H7l3 3" />
      </svg>
    ),
  },
];

const steps = [
  { title: "加入官方帳號", text: "掃描 QR Code 或點按鈕，把「揪團分帳」加為 LINE 好友。" },
  { title: "開團、邀朋友", text: "點選單的「建立揪團」，再把邀請分享給同行的朋友。" },
  { title: "記帳、結算", text: "旅途中誰付錢就記一筆，結束後看結算，照著轉帳就搞定。" },
];

const faqs = [
  { q: "要收費嗎？", a: "完全免費，開團、記帳、結算都不用錢。" },
  { q: "朋友也要下載 App 嗎？", a: "不用。揪團分帳直接在 LINE 裡開啟，只要有 LINE 就能加入。" },
  { q: "可以用外幣記帳嗎？", a: "可以。建立揪團時選擇幣別即可，同一團使用同一種幣別。" },
  { q: "我的資料安全嗎？", a: "我們只使用 LINE 提供的名稱與頭像辨識你，揪團內容只有成員看得到。" },
];

function LineButton({ children }: { children: ReactNode }) {
  return (
    <a className="btn primary" href={startUrl}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
        <path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.5s5.9-3.5 8-6c1.5-1.6 2-3.2 2-4.8C22 6.6 17.5 3 12 3z" />
      </svg>
      {children}
    </a>
  );
}

function Brand() {
  return (
    <a className="brand" href="#top">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="" />
      <span>
        揪團分帳<small>SPLITTINGGO</small>
      </span>
    </a>
  );
}

/** 官網首頁（App 本體在 /games） */
export default async function LandingPage() {
  const qrSvg = await QRCode.toString(startUrl, { type: "svg", margin: 0, color: { dark: "#173A4F", light: "#FFFFFF" } });

  return (
    <div className="lp" id="top">
      <nav>
        <div className="wrap">
          <Brand />
          <div className="links">
            <a href="#features">功能</a>
            <a href="#how">怎麼用</a>
            <a href="#faq">常見問題</a>
            <a className="btn-s" href={startUrl}>
              開始揪團
            </a>
          </div>
        </div>
      </nav>

      <header className="hero">
        <div className="sun" />
        <svg className="mountains" viewBox="0 0 1440 260" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 150 L180 70 L330 140 L520 40 L720 150 L900 80 L1080 150 L1260 60 L1440 130 V260 H0Z" fill="#FFD9A6" opacity=".55" />
          <path d="M0 200 L160 130 L360 200 L560 110 L760 200 L980 120 L1200 200 L1440 140 V260 H0Z" fill="#FFE8C8" opacity=".7" />
        </svg>
        <div className="road" />
        <div className="wrap grid">
          <div>
            <h1>
              揪人出去玩，
              <br />
              帳交給我們算。
            </h1>
            <p className="lead">
              在 LINE 裡就能開揪團、記帳單，旅程結束自動算出誰該轉給誰多少。不用下載 App，也不用再對著收據按計算機。
            </p>
            <div className="cta">
              <LineButton>用 LINE 開始揪團</LineButton>
              <a className="btn ghost" href="#how">
                看看怎麼用
              </a>
            </div>
            <div className="badges">
              <span>免下載</span>
              <span>免註冊</span>
              <span>完全免費</span>
              <span>支援外幣</span>
            </div>
          </div>

          <div className="phone" aria-hidden="true">
            <div className="bar">
              <span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo.svg" alt="" />
                揪團分帳
              </span>
              <span className="av">明</span>
            </div>
            <div className="banner">
              <b>下一趟去哪？</b>
              <small>揪好朋友，帳交給我們算</small>
              <i />
            </div>
            {sampleEvents.map((e) => (
              <div className="ticket" key={e.title}>
                <div className="l">
                  <span className={e.draft ? "tag g" : "tag"}>{e.tag}</span>
                  <h4>{e.title}</h4>
                  <div className="m">
                    {e.place} · {e.people} 人
                  </div>
                  <div className="dots">
                    {memberColors.slice(0, e.people).map((c) => (
                      <i key={c} style={{ background: c }} />
                    ))}
                  </div>
                </div>
                <div className="r">
                  {e.month}
                  <b>{e.day}</b>
                  <em>{e.total}</em>
                </div>
              </div>
            ))}
            <span className="fab">＋ 建立揪團</span>
          </div>
        </div>
      </header>

      <section id="features">
        <div className="wrap center">
          <div className="eyebrow">FEATURES</div>
          <h2>出去玩只管玩，算錢的事我們來</h2>
          <p className="sub">從開團、邀朋友、記帳到結算，全部在 LINE 裡完成。</p>
          <div className="feats" style={{ textAlign: "left" }}>
            {features.map((f) => (
              <div className="feat" key={f.title}>
                <div className="ic">{f.icon}</div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how">
        <div className="wrap center">
          <div className="eyebrow">HOW IT WORKS</div>
          <h2>三步驟，出發！</h2>
          <div className="steps">
            {steps.map((s, i) => (
              <div className="step" key={s.title}>
                <div className="n">{i + 1}</div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="wrap show">
          <div className="pass">
            <div className="top">
              <div>
                <small>結算結果</small>
                <b>墾丁三天兩夜</b>
              </div>
              <div style={{ textAlign: "right" }}>
                <small>總花費</small>
                <b>NT$12,480</b>
              </div>
            </div>
            {sampleTransfers.map((t) => (
              <div className="row" key={t.from}>
                <span className="who" style={{ background: t.fromColor }}>
                  {t.from}
                </span>
                <span className="arrow" />
                <span className="who" style={{ background: t.toColor }}>
                  {t.to}
                </span>
                <span className="amt">{t.amount}</span>
              </div>
            ))}
          </div>
          <div>
            <div className="eyebrow">SETTLE UP</div>
            <h2>
              誰該給誰，
              <br />
              一張票根說清楚
            </h2>
            <p className="sub">不用再拉 Excel、不用在群組裡算半天。所有帳單加總後自動分攤，結果像登機證一樣清楚。</p>
            <div className="list">
              <div>每筆帳單可以選擇由哪些人分攤</div>
              <div>出國用日圓、美金等外幣記帳也沒問題</div>
              <div>除不盡的零頭公平分配，不會有人一直吃虧</div>
            </div>
          </div>
        </div>
      </section>

      <section id="faq">
        <div className="wrap center">
          <div className="eyebrow">FAQ</div>
          <h2>常見問題</h2>
          <div className="faq" style={{ textAlign: "left" }}>
            {faqs.map((f, i) => (
              <details key={f.q} open={i < 2}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <div className="wrap">
        <div className="final">
          <div>
            <h2>下一趟，帶著揪團分帳出發</h2>
            <p>加入 LINE 好友，馬上開第一團。</p>
            <div className="cta">
              <LineButton>用 LINE 開始揪團</LineButton>
            </div>
          </div>
          <div className="qr">
            <div className="qr-code" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            手機掃描開始
          </div>
        </div>
      </div>

      <footer>
        <div className="wrap">
          <Brand />
          <div>© 2026 揪團分帳 SplittingGo</div>
        </div>
      </footer>
    </div>
  );
}
