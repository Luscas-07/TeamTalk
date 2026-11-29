import { NextResponse } from "next/server";
import { MIN_PASSWORD_LENGTH } from "@/lib/data/api";
import { getAdminSupabase, HttpError, requireAdmin } from "@/lib/supabase/server";
import { assertSameOrigin, jsonError } from "../../../_shared";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * RF-003: Administrador altera a senha de Colaborador/Convidado.
 * O banco só aceita a troca com uma autorização de uso único emitida aqui
 * (grant_password_change), o que impede o usuário de trocar a própria senha
 * pela API do Supabase Auth (RF-004).
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const { adminId } = await requireAdmin();
    const { id } = await ctx.params;
    if (!UUID_RE.test(id)) throw new HttpError(400, "invalid_user");
    const body = (await req.json().catch(() => null)) as { password?: string } | null;
    const password = body?.password ?? "";
    if (password.length < MIN_PASSWORD_LENGTH) throw new HttpError(400, "weak_password");

    const admin = getAdminSupabase();
    const grant = await admin.rpc("grant_password_change", { p_admin: adminId, p_user: id });
    if (grant.error) throw new HttpError(403, "forbidden");

    const { error } = await admin.auth.admin.updateUserById(id, { password });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e);
  }
}
