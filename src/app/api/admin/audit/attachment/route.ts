import { NextResponse } from "next/server";
import { getAdminSupabase, HttpError, requireAdmin } from "@/lib/supabase/server";
import { assertSameOrigin, jsonError } from "../../_shared";

/**
 * Link temporário (2 min) para anexo auditado — inclusive de mensagem apagada.
 * O acesso é registrado no banco por audit_attachment_path, executado com a
 * sessão do próprio Administrador.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const { supabase } = await requireAdmin();
    const body = (await req.json().catch(() => null)) as { eventId?: number } | null;
    const eventId = Number(body?.eventId);
    if (!Number.isInteger(eventId) || eventId <= 0) throw new HttpError(400, "invalid_event");

    const { data: path, error } = await supabase.rpc("audit_attachment_path", { p_event_id: eventId });
    if (error) throw new HttpError(403, "forbidden");
    if (!path) throw new HttpError(404, "not_found");

    const signed = await getAdminSupabase().storage.from("attachments").createSignedUrl(path as string, 120);
    if (signed.error || !signed.data) throw new HttpError(404, "not_found");
    return NextResponse.json({ url: signed.data.signedUrl });
  } catch (e) {
    return jsonError(e);
  }
}
