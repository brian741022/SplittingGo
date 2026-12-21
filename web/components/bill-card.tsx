import Link from "next/link";
import { formatAmount } from "../money";
import type { Bill, Currency, Member } from "../types";
import { Avatar } from "./avatar";

const dateFormat = new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric" });

export function BillCard({ bill, payer, currency, myId }: { bill: Bill; payer?: Member; currency: Currency; myId: number }) {
  const mine = bill.shares.find((s) => s.member_id === myId);
  return (
    <Link href={`/bills/${bill.bill_id}`} className="flex items-center gap-3 px-4 py-3 active:bg-gray-50">
      {payer ? <Avatar member={payer} /> : <span className="size-10 rounded-full bg-gray-100" />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{bill.title}</p>
        <p className="truncate text-xs text-gray-500">
          {payer?.display_name ?? "已離開的成員"} 付款 · {dateFormat.format(new Date(bill.create_time))}
          {bill.image_url && " · 📷"}
        </p>
      </div>
      <div className="text-right">
        <p className="font-semibold tabular-nums">{formatAmount(bill.total, currency)}</p>
        {mine && <p className="text-xs text-gray-400">{mine.charge === null ? "均分" : `你 ${formatAmount(mine.charge, currency)}`}</p>}
      </div>
    </Link>
  );
}
