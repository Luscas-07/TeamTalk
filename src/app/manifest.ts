import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "TeamTalk — Comunicação corporativa",
    short_name: "TeamTalk",
    description: "Conversas, grupos e canais do setor estratégico.",
    start_url: "/conversas",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f6f8",
    // Android pinta a barra de navegação (rodapé) do app instalado com esta cor:
    // usa a mesma superfície da barra inferior do TeamTalk. O topo é ajustado
    // em tempo real pelo <meta name="theme-color"> (ver src/lib/system-bars.ts).
    theme_color: "#ffffff",
    lang: "pt-BR",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
