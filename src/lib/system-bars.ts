/**
 * Cor da barra de status do celular (meta theme-color) para que ela pareça
 * continuação do topo de cada tela, nos temas claro e escuro.
 *
 * No Android, o app instalado (WebAPK) pinta:
 *  - a barra de status (topo) com o <meta name="theme-color"> da página;
 *  - a barra de navegação (rodapé) com o theme_color do manifesto.
 * Por isso o manifesto usa a cor da barra inferior do app (superfície clara).
 */
export const BAR_COLORS = {
  light: { header: "#ee4d2d", login: "#f45f30", surface: "#ffffff", page: "#f5f6f8" },
  dark: { header: "#1b2430", login: "#f45f30", surface: "#161d27", page: "#0f141c" },
} as const;

/** Telas cujo topo não é a barra laranja/escura padrão. */
export function topBarColor(pathname: string, dark: boolean): string {
  const c = dark ? BAR_COLORS.dark : BAR_COLORS.light;
  if (pathname === "/login" || pathname.startsWith("/login/")) return c.login;
  if (pathname.startsWith("/termos") || pathname.startsWith("/primeiro-acesso")) return c.surface;
  if (pathname.startsWith("/instalar")) return c.page;
  return c.header;
}

export function setTopBarColor(color: string) {
  // Atualiza todas as cópias (a navegação do Next pode reinserir a tag do <head>).
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  if (!metas.length) {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = color;
    document.head.appendChild(meta);
    return;
  }
  metas.forEach((m) => {
    if (m.content !== color) m.content = color;
  });
}

/** Versão em texto para o script que roda antes da hidratação (evita "piscar"). */
export const topBarScript = `var C=${JSON.stringify(BAR_COLORS)},p=location.pathname,k=d?C.dark:C.light,c=k.header;if(p==='/login'||p.indexOf('/login/')===0)c=k.login;else if(p.indexOf('/termos')===0||p.indexOf('/primeiro-acesso')===0)c=k.surface;else if(p.indexOf('/instalar')===0)c=k.page;document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute('content',c)});`;
