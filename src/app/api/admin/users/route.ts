import { NextResponse } from "next/server";
import { MIN_PASSWORD_LENGTH } from "@/lib/data/api";
import { getAdminSupabase, HttpError, requireAdmin } from "@/lib/supabase/server";
import { assertSameOrigin, jsonError } from "../_shared";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ROLES = new Set(["admin", "collaborator", "guest"]);

/**
 * RF-001: cadastro de usuário pelo Administrador.
 * A chave secreta é usada SOMENTE aqui, no servidor, após validar o Admin.
 * O perfil é criado pelo gatilho do banco a partir do app_metadata.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const { adminId } = await requireAdmin();
    const body = (await req.json().catch(() => null)) as {
      full_name?: string; email?: string; role?: string; password?: string;
      guest?: { can_start_direct?: boolean; can_send_attachments?: boolean; can_view_prior_history?: boolean };
    } | null;

    const fullName = body?.full_name?.trim() ?? "";
    const email = body?.email?.trim().toLowerCase() ?? "";
    const role = body?.role ?? "";
    const password = body?.password ?? "";
    if (fullName.length < 2 || fullName.length > 120) throw new HttpError(400, "invalid_name");
    if (!EMAIL_RE.test(email)) throw new HttpError(400, "invalid_email");
    if (!ROLES.has(role)) throw new HttpError(400, "invalid_role");
    if (password.length < MIN_PASSWORD_LENGTH) throw new HttpError(400, "weak_password"); // RN-015

    const admin = getAdminSupabase();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
      app_metadata: {
        tt_role: role,
        tt_created_by: adminId,
        ...(role === "guest"
          ? {
              tt_guest: {
                can_start_direct: !!body?.guest?.can_start_direct,
                can_send_attachments: !!body?.guest?.can_send_attachments,
                can_view_prior_history: !!body?.guest?.can_view_prior_history,
              },
            }
          : {}),
      },
    });
    if (error || !data.user) {
      if (error && /already|exists|registered/i.test(error.message)) {
        return NextResponse.json({ error: "duplicate", code: "duplicate" }, { status: 409 });
      }
      throw error ?? new Error("createUser failed");
    }

    const { data: profile, error: pErr } = await admin.from("profiles").select("*").eq("id", data.user.id).single();
    if (pErr) throw pErr;
    return NextResponse.json({ profile }, { status: 201 });
  } catch (e) {
    return jsonError(e);
  }
}
