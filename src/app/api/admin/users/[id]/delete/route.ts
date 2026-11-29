import { NextResponse } from "next/server";
import { getAdminSupabase, HttpError, requireAdmin } from "@/lib/supabase/server";
import { assertSameOrigin, jsonError } from "../../../_shared";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Remove only a confirmed, inactive test account without business history.
 * The database guard prevents deleting protected accounts even from Auth.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const { adminId } = await requireAdmin();
    const { id } = await ctx.params;
    if (!UUID.test(id) || id === adminId) throw new HttpError(400, "invalid_user");
    const body = (await req.json().catch(() => null)) as {
      email?: string;
      confirm_test_account?: boolean;
    } | null;
    if (body?.confirm_test_account !== true ||
        typeof body.email !== "string" || !body.email.trim()) {
      throw new HttpError(400, "confirmation_required");
    }
    const admin = getAdminSupabase();
    const { data: target, error: lookupError } = await admin.from("profiles")
      .select("id,email,role,is_active").eq("id", id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!target) throw new HttpError(404, "not_found");
    if (target.role === "admin") throw new HttpError(403, "admin_protected");
    if (target.is_active || target.email.toLowerCase() !== body.email.trim().toLowerCase()) {
      throw new HttpError(409, "delete_requires_inactive_test_account");
    }
    // This grant is one-time, short-lived and checks all dependencies.
    const { error: grantError } = await admin.rpc("grant_test_user_deletion", {
      p_admin: adminId, p_user: id,
    });
    if (grantError) throw new HttpError(409, "delete_blocked_by_history");

    // The profile is cascade-deleted only while the DB grant exists.
    // Auth identities/sessions are removed by the supported Supabase Admin API.
    const { error: deletionError } = await admin.auth.admin.deleteUser(id);
    if (deletionError) {
      console.error("[admin-api] Cannot delete test user", { code: deletionError.code });
      throw new HttpError(409, "delete_blocked_by_history");
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
