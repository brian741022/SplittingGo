import { describe, expect, it } from "vitest";
import { buildInviteMessage, buildInviteUrl } from "@/web/invite";
import type { EventItem } from "@/web/types";

const event: EventItem = {
  event_id: 7,
  title: "墾丁三天兩夜",
  content: null,
  start_day: "2026-12-24",
  end_day: null,
  start_time: null,
  end_time: null,
  currency: "TWD",
  category_ids: [],
  is_published: true,
  is_host: true,
  member_count: 3,
  invite_code: "ABCDE23456",
  create_time: "",
  update_time: "",
};

describe("邀請", () => {
  it("連結指向 LIFF 的加入活動頁", () => {
    expect(buildInviteUrl("2013243436-abc", "ABCDE23456")).toBe(
      "https://liff.line.me/2013243436-abc/join?code=ABCDE23456",
    );
  });

  it("分享卡片帶活動名稱、時間、主揪與加入按鈕", () => {
    const url = buildInviteUrl("x", "ABCDE23456");
    const message = buildInviteMessage(event, "Brian", url);
    expect(message.type).toBe("flex");
    const json = JSON.stringify(message);
    expect(json).toContain("墾丁三天兩夜");
    expect(json).toContain("主揪：Brian");
    expect(json).toContain("12/24");
    expect(json).toContain(url);
    expect((message as { altText: string }).altText).toBe("Brian 邀請你加入「墾丁三天兩夜」");
  });

  it("沒有日期時不放時間列", () => {
    const message = buildInviteMessage({ ...event, start_day: null }, "Brian", "u");
    const body = (message as { contents: { body: { contents: unknown[] } } }).contents.body.contents;
    expect(body).toHaveLength(2);
  });
});
