import "server-only";
import { NextResponse } from "next/server";
import { HttpError } from "@/lib/supabase/server";

export function jsonError(e: unknown) {
  if (e instanceof HttpError) {
    return NextResponse.json({ error: e.message, code: e.status === 401 ? "unauthorized" : e.status === 403 ? "forbidden" : "validation" }, { status: e.status });
  }
  console.error("[admin-api]", e);
  return NextResponse.json({ error: "internal_error", code: "unknown" }, { status: 500 });
}

/** Bloqueia chamadas de outras origens (defesa contra CSRF). */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) throw new HttpError(403, "forbidden");
}
