// 요청 본문을 크기 제한을 두고 읽기. Route Handler 는 기본 제한이 없어서 req.json() 을 바로 부르면
// 큰 요청 하나로 메모리가 차 pod 가 죽음 (로그인 전에도 부를 수 있는 /api/auth/token 이 특히 위험).
// Content-Length 는 없거나 거짓일 수 있어 읽으면서 셈.
export const MAX_JSON_BYTES = 2 * 1024 * 1024;

/** 제한을 넘으면 null */
export async function readTextLimited(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** 너무 크거나 JSON 이 아니면 null — 부르는 쪽 스키마 검증에서 걸러짐 */
export async function readJsonLimited(req: Request, max = MAX_JSON_BYTES): Promise<unknown> {
  const text = await readTextLimited(req, max).catch(() => null);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
