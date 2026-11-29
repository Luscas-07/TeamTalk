/** Configuração pública (lida no navegador e no servidor). */
export const config = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseKey:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  demoMode: process.env.NEXT_PUBLIC_TT_DEMO_MODE === "true",
};

export const isSupabaseConfigured = Boolean(config.supabaseUrl && config.supabaseKey);
