// Route Handler / Server Action 공용 인증 헬퍼.
// proxy.ts가 x-user-id 헤더를 주입하므로 여기서 바로 읽는다.
import { headers } from "next/headers";

export async function requireUserId(): Promise<number> {
  const h = await headers();
  const raw = h.get("x-user-id");
  const id = raw ? Number.parseInt(raw, 10) : NaN;
  if (!Number.isFinite(id)) {
    throw new Error("UNAUTHENTICATED");
  }
  return id;
}
