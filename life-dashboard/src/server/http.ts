import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z, ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

/** Wraps a route handler: consistent JSON errors, no stack traces leaked. */
export function route<C>(fn: (req: NextRequest, ctx: C) => Promise<Response>) {
  return async (req: NextRequest, ctx: C): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof HttpError) {
        return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
      }
      if (err instanceof ZodError) {
        return NextResponse.json({ error: "Datos no válidos", issues: err.issues.map((i) => i.message) }, { status: 400 });
      }
      console.error(`[api] ${req.method} ${req.nextUrl.pathname}`, err);
      return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
  };
}

export async function parseBody<T extends z.ZodType>(req: NextRequest, schema: T): Promise<z.infer<T>> {
  if (!req.headers.get("content-type")?.includes("application/json")) {
    throw new HttpError(415, "Se esperaba application/json");
  }
  const raw = await req.json().catch(() => {
    throw new HttpError(400, "JSON no válido");
  });
  return schema.parse(raw);
}

export const json = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);

export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida (YYYY-MM-DD)");
export const zTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora no válida (HH:mm)");
export const zIso = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Fecha/hora no válida");

export function isoParam(req: NextRequest, name: string): string {
  const v = req.nextUrl.searchParams.get(name);
  if (!v || Number.isNaN(Date.parse(v))) throw new HttpError(400, `Parámetro ${name} no válido`);
  return new Date(v).toISOString();
}
