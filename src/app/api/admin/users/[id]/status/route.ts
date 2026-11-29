import { NextResponse } from "next/server";
import { getAdminSupabase, HttpError, requireAdmin } from "@/lib/supabase/server";
import { assertSameOrigin, jsonError } from "../../../_shared";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Activate/deactivate non-admin accounts; never delete their history. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const { adminId } = await requireAdmin();
    const { id } = await ctx.params;
    if (!UUID.test(id) || id === adminId) throw new HttpError(400, "invalid_user");
    const body = (await req.json().catch(() => null)) as { active?: boolean } | null;
    if (typeof body?.active !== "boolean") throw new HttpError(400, "invalid_status");

    const admin = getAdminSupabase();
    const { data: target, error: lookError } = await admin.from("profiles")
      .select("id,email,role,is_active").eq("id", id).maybeSingle();
    if (lookError) throw lookError;
    if (!target) throw new HttpError(404, "not_found");
    if (target.role === "admin") throw new HttpError(403, "admin_protected");
    if (target.is_active === body.active) {
      return NextResponse.json({ profile: target });
    }

    if (body.active) {
      // Unban first; DB RLS continues blocking access until state is active.
      const { error: authError } = await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
      if (authError) throw new HttpError(502, "auth_sync_failed");
    }

    // Service-only RPC enforces active-Admin and non-admin target, and logs it.
    const { data: profile, error: stateError } = await admin.rpc("set_user_active", {
      p_admin: adminId, p_user: id, p_active: body.active,
    });
    if (stateError || !profile) throw new HttpError(409, "status_change_failed");

    if (!body.active) {
      // Existing JWTs cannot bypass DB policies while the Auth ban takes effect.
      const { error: authError } = await admin.auth.admin.updateUserById(id, {
        ban_duration: "876000h",
      });
      if (authError) throw new HttpError(502, "auth_sync_failed");
    }

    return NextResponse.json({ profile });
  } catch (error) {
    return jsonError(error);
  }
}
