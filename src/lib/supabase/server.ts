import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "../config";

/** Cliente com a sessão do usuário (cookies) — respeita RLS. */
export async function getServerSupabase(): Promise<SupabaseClient> {
  if (config.demoMode) throw new HttpError(403, "demo_mode");
  const store = await cookies();
  return createServerClient(config.supabaseUrl, config.supabaseKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Chamado em contexto somente leitura; o proxy renova a sessão.
        }
      },
    },
  });
}

/**
 * Cliente administrativo (chave secreta). SOMENTE servidor, somente após
 * verificar que quem chama é Administrador. Ignora RLS.
 */
export function getAdminSupabase(): SupabaseClient {
  if (config.demoMode) throw new HttpError(403, "demo_mode");
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY ausente no servidor");
  return createClient(config.supabaseUrl, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Garante que a requisição vem de um Administrador autenticado. */
export async function requireAdmin(): Promise<{ adminId: string; supabase: SupabaseClient }> {
  const supabase = await getServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new HttpError(401, "unauthorized");
  const { data: profile } = await supabase.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin" || profile.is_active === false) throw new HttpError(403, "forbidden");
  return { adminId: user.id, supabase };
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
