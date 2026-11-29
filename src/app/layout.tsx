import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";
import { topBarScript } from "@/lib/system-bars";

export const metadata: Metadata = {
  title: { default: "TeamTalk", template: "%s · TeamTalk" },
  description: "Comunicação interna do setor estratégico — conversas, grupos e canais corporativos.",
  applicationName: "TeamTalk",
  appleWebApp: { capable: true, title: "TeamTalk", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

// Aplica o tema salvo antes da hidratação (evita "piscar" claro/escuro).
const themeScript = `(function(){try{var t=localStorage.getItem('tt-theme')||'light';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';${topBarScript}var l=localStorage.getItem('tt-locale');if(l)document.documentElement.lang=l;}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" data-theme="light" suppressHydrationWarning>
      <head>
        {/* Gerenciado pelo app (tema + rota), não pelo Next, para a barra de status acompanhar o topo da tela. */}
        <meta name="theme-color" content="#ee4d2d" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
