import type { Member } from "../types";

/** 沒有頭像時依成員編號輪流使用的底色 */
const COLORS = ["bg-brand", "bg-sun", "bg-[#4aa3a2]", "bg-[#7c6bd6]", "bg-[#e2648f]", "bg-ink"] as const;

const SIZES = { sm: "size-8 text-sm", md: "size-10 text-base", lg: "size-14 text-xl" } as const;

/** LINE 頭像；沒有頭像時顯示名字第一個字 */
export function Avatar({ member, size = "md" }: { member: Member; size?: keyof typeof SIZES }) {
  const className = `${SIZES[size]} shrink-0 rounded-full`;
  if (member.picture_url) {
    // LINE 頭像網域不固定，用一般 img 即可
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={member.picture_url} alt={member.display_name} className={`${className} object-cover`} />;
  }
  return (
    <span className={`${className} flex items-center justify-center font-bold text-white ${COLORS[member.member_id % COLORS.length]}`}>
      {Array.from(member.display_name)[0] ?? "?"}
    </span>
  );
}
