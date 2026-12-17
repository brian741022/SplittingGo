import { randomInt } from "node:crypto";

// 去掉容易看錯的 0/O、1/I/L
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_CODE_LENGTH = 10;

/** 產生 10 碼邀請碼，約 49 位元的隨機性 */
export function generateInviteCode(): string {
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}

/** 邀請碼重複（唯一值衝突）時重試 */
type DbResult<T> = { data: T; error: { code?: string; message?: string } | null };

export async function withInviteCode<T>(run: (code: string) => PromiseLike<DbResult<T>>, attempts = 3): Promise<DbResult<T>> {
  let result = await run(generateInviteCode());
  for (let i = 1; i < attempts && result.error?.code === "23505" && result.error.message?.includes("invite_code"); i++) {
    result = await run(generateInviteCode());
  }
  return result;
}
