import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureUser } from "@/server/auth";
import { safeEqual } from "@/server/crypto";
import { env, ownerEmail } from "@/server/env";
import { HttpError, parseBody, route } from "@/server/http";
import { cookieOptions, SESSION_COOKIE, SESSION_MAX_AGE, signSession } from "@/server/session";

// Naive per-instance throttle: 8 failed attempts per IP every 15 minutes.
const attempts = new Map<string, { count: number; reset: number }>();

export const POST = route(async (req) => {
  if (!env.appPassword) throw new HttpError(400, "El acceso con contraseña no está activado");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const entry = attempts.get(ip);
  if (entry && entry.reset > Date.now() && entry.count >= 8) throw new HttpError(429, "Demasiados intentos. Espera unos minutos.");

  const { password } = await parseBody(req, z.object({ password: z.string().min(1).max(200) }));
  if (!safeEqual(password, env.appPassword)) {
    const e = entry && entry.reset > Date.now() ? entry : { count: 0, reset: Date.now() + 15 * 60_000 };
    e.count++;
    if (attempts.size > 1000) attempts.clear();
    attempts.set(ip, e);
    throw new HttpError(401, "Contraseña incorrecta");
  }
  attempts.delete(ip);
  const user = await ensureUser(ownerEmail());
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signSession({ userId: user.id, email: user.email }), cookieOptions(SESSION_MAX_AGE));
  return res;
});
