import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { env } from "./env";

export const SESSION_COOKIE = "ld_session";
export const OAUTH_COOKIE = "ld_oauth";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export type Session = { userId: string; email: string };

const secretKey = () => new TextEncoder().encode(env.sessionSecret);

export async function signSession(session: Session): Promise<string> {
  return new SignJWT({ email: session.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifySession(token?: string): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.email !== "string") return null;
    return { userId: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

/** Short-lived signed payloads (OAuth state + PKCE verifier) kept in an httpOnly cookie. */
export async function signShortLived(data: Record<string, string>, seconds = 600): Promise<string> {
  return new SignJWT(data).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${seconds}s`).sign(secretKey());
}

export async function verifyShortLived(token?: string): Promise<Record<string, string> | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return payload as Record<string, string>;
  } catch {
    return null;
  }
}

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: env.isProd,
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});
