// TOTP (RFC 6238, SHA-1·6자리·30초) — 아이폰 '암호' 앱·Google Authenticator 등과 호환. 외부 라이브러리 없이 node:crypto.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of clean) {
    value = (value << 5) | B32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

// 160비트 랜덤 비밀키 (base32)
export function newTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", secret).update(msg).digest();
  const off = h[h.length - 1] & 0x0f;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 10 ** digits).padStart(digits, "0");
}

// 앞뒤 30초(시계 오차) 까지 허용, 상수 시간 비교.
export function verifyTotp(secretB32: string, code: string, now = Date.now()): boolean {
  return totpStep(secretB32, code, now) !== null;
}

// 이미 쓴 코드는 다시 못 씀 (RFC 6238 5.2) — 어깨너머로 본 코드를 90초 안에 또 쓰는 것 방지.
// 메모리에만 둠 (단일 인스턴스, 재시작해도 코드는 90초면 끝).
const lastStep = new Map<number, number>();
export function consumeTotp(userId: number, secretB32: string, code: string, now = Date.now()): boolean {
  const step = totpStep(secretB32, code, now);
  if (step === null || step <= (lastStep.get(userId) ?? -1)) return false;
  lastStep.set(userId, step);
  return true;
}

function totpStep(secretB32: string, code: string, now: number): number | null {
  const c = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const secret = base32Decode(secretB32);
  const step = Math.floor(now / 1000 / 30);
  for (const d of [-1, 0, 1]) {
    const expected = hotp(secret, step + d);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(c))) return step + d;
  }
  return null;
}

// 인증 앱에 등록하는 otpauth:// 주소 (아이폰은 탭하면 '암호' 앱에 바로 추가)
export function otpauthUrl(secretB32: string, account: string, issuer = "gotrip"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
