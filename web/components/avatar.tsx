import type { Member } from "../types";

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
    <span className={`${className} flex items-center justify-center bg-line-light font-semibold text-line-dark`}>
      {Array.from(member.display_name)[0] ?? "?"}
    </span>
  );
}
