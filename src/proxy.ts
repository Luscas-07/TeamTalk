import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PUBLIC_PATHS = ["/login", "/instalar", "/offline.html", "/manifest.webmanifest", "/sw.js"];

/**
 * Renova a sessão do Supabase (cookies) e faz a checagem otimista de
 * autenticação das rotas privadas. A autorização real fica no banco (RLS)
 * e nas rotas de API do servidor.
 *
 * Usa `getClaims()` (recomendado pelo Supabase para proxy/middleware): valida
 * a assinatura do JWT localmente quando o projeto usa chaves assimétricas
 * (JWKS em cache) e só consulta o Auth pela rede quando necessário — inclusive
 * para renovar um token expirado. Antes, `getUser()` fazia uma ida e volta ao
 * Auth em TODA navegação, o que atrasava a abertura de cada conversa.
 * O cabeçalho Server-Timing (`auth`) mostra esse custo no DevTools.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (process.env.NEXT_PUBLIC_TT_DEMO_MODE === "true" || !url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const started = performance.now();
  const { data } = await supabase.auth.getClaims();
  const timing = `auth;dur=${(performance.now() - started).toFixed(1)}`;
  const user = data?.claims?.sub ?? null;
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!user && !isPublic && !path.startsWith("/api/")) {
    const to = request.nextUrl.clone();
    to.pathname = "/login";
    to.search = "";
    const redirect = NextResponse.redirect(to);
    redirect.headers.set("Server-Timing", timing);
    return redirect;
  }
  response.headers.set("Server-Timing", timing);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icons/|favicon|icon.svg|apple-icon.png|.*\\.(?:png|svg|jpg|jpeg|webp|ico)$).*)"],
};
