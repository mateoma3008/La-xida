import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { cookieOptions, SESSION_COOKIE } from "@/server/session";

export const POST = route(async () => {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
  return res;
});
