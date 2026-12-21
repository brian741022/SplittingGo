import { formatSchedule } from "./format";
import type { Liff } from "@line/liff";
import type { EventItem } from "./types";

export type ShareMessage = Parameters<Liff["shareTargetPicker"]>[0][number];

/** 邀請連結：在 LINE 裡點開會直接進入 LIFF 的加入活動頁 */
export function buildInviteUrl(liffId: string, inviteCode: string): string {
  return `https://liff.line.me/${liffId}/join?code=${encodeURIComponent(inviteCode)}`;
}

/** 分享到 LINE 的 Flex 訊息卡片：聊天室裡就看得到活動名稱、時間與主揪 */
export function buildInviteMessage(event: EventItem, hostName: string, url: string): ShareMessage {
  const schedule = formatSchedule(event);
  const text = (value: string, extra: { size?: string; weight?: "bold"; color?: string } = {}) =>
    ({ type: "text", text: value, wrap: true, ...extra }) as const;
  return {
    type: "flex",
    altText: `${hostName} 邀請你加入「${event.title}」`,
    contents: {
      type: "bubble",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#06C755",
        paddingAll: "16px",
        contents: [text("揪團分帳邀請", { color: "#FFFFFF", size: "sm", weight: "bold" })],
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          text(event.title, { size: "lg", weight: "bold" }),
          ...(schedule ? [text(schedule, { size: "sm", color: "#666666" })] : []),
          text(`主揪：${hostName}`, { size: "sm", color: "#666666" }),
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [
          { type: "button", style: "primary", color: "#06C755", action: { type: "uri", label: "加入活動", uri: url } },
        ],
      },
    },
  };
}
