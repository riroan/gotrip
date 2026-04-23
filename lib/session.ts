// Edge runtime 호환. middleware.ts에서 사용.
// jose만 씀 (bcryptjs는 Node 전용이라 여기서 안 씀).
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "gotrip-session";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30일

export type SessionPayload = {
  sub: string;
  email: string;
};

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET missing or too short. Generate: openssl rand -base64 32");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ sub: payload.sub, email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SEC}s`)
    .sign(getSecret());
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") {
      return null;
    }
    return { sub: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}
