#!/usr/bin/env bash
# Sonda de latência da infraestrutura online (somente leitura, sem login).
# Roda no GitHub Actions (mesma região padrão das funções da Vercel, EUA-Leste)
# e mede os saltos de rede que entram na abertura de uma conversa:
#   1. Vercel: tempo até o primeiro byte de uma navegação RSC para uma rota
#      privada (sem sessão → redirecionamento do proxy), quente e fria.
#   2. Supabase Auth: o mesmo GET /auth/v1/user que `auth.getUser()` faz no
#      proxy a cada requisição (token inválido → 401, mesmo caminho de rede).
#   3. Supabase JWKS: se o projeto publica chaves assimétricas, `getClaims()`
#      valida o JWT localmente, sem esse salto de rede.
#   4. Supabase REST (PostgREST): ida e volta de uma consulta mínima.
# A URL e a chave publicável do Supabase são lidas do JavaScript público do
# site (já são públicas por definição); a chave não é impressa.
set -uo pipefail
SITE="${PERF_SITE:-https://teamtalk-seven.vercel.app}"
N="${PERF_SAMPLES:-10}"
OUT="${GITHUB_STEP_SUMMARY:-/dev/null}"

html="$(curl -fsSL "$SITE/login")" || { echo "Site inacessível: $SITE"; exit 0; }
SB_URL="${PERF_SUPABASE_URL:-}"; SB_KEY=""
chunks="$(grep -o '/_next/static/[^"\\ ]*\.js' <<<"$html" | sort -u)"
echo "Arquivos JS públicos analisados: $(wc -l <<<"$chunks")"
for chunk in $chunks; do
  js="$(curl -fsSL "$SITE$chunk" || true)"
  [[ -z "$SB_URL" ]] && SB_URL="$(grep -o 'https://[a-z0-9]\{20\}\.supabase\.co' <<<"$js" | head -1)"
  [[ -z "$SB_KEY" ]] && SB_KEY="$(grep -o 'sb_publishable_[A-Za-z0-9_-]\+' <<<"$js" | head -1)"
  [[ -z "$SB_KEY" ]] && SB_KEY="$(grep -o 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]\+\.[A-Za-z0-9_-]\+' <<<"$js" | head -1)"
  [[ -n "$SB_URL" && -n "$SB_KEY" ]] && break
done

# Mediana em ms de uma coluna de segundos (curl -w).
med() { sort -n | awk '{a[NR]=$1} END {if (NR==0) {print "—"; exit} m=(NR%2)?a[(NR+1)/2]:(a[NR/2]+a[NR/2+1])/2; printf "%d ms", m*1000}'; }

# Amostras com conexão nova a cada pedido (pior caso: função fria ou conexão nova).
sample_new() { for _ in $(seq "$N"); do curl -s -o /dev/null -w '%{time_starttransfer}\n' "$@"; done; }
# Amostras reaproveitando a conexão (como um servidor quente faz).
sample_reuse() {
  local url="$1"; shift
  local args=()
  for _ in $(seq "$((N + 1))"); do args+=(-o /dev/null "$url"); done
  curl -s -w '%{time_starttransfer}\n' "$@" "${args[@]}" | tail -n +2
}

FAKE_ID="00000000-0000-4000-8000-000000000000"
{
  echo "### Sonda de latência da infraestrutura (Actions → Vercel/Supabase)"
  echo
  echo "Origem: runner do GitHub Actions. Site: $SITE. Amostras: $N por medição."
  echo
  echo "| Salto | Conexão nova (TTFB mediano) | Conexão reaproveitada (TTFB mediano) |"
  echo "|---|---|---|"
  echo "| Vercel: navegação RSC para /conversas/[id] (sem sessão) | $(sample_new -H 'RSC: 1' "$SITE/conversas/$FAKE_ID" | med) | $(sample_reuse "$SITE/conversas/$FAKE_ID" -H 'RSC: 1' | med) |"
  echo "| Vercel: documento /login | $(sample_new "$SITE/login" | med) | $(sample_reuse "$SITE/login" | med) |"
  if [[ -n "$SB_URL" ]]; then
    [[ -z "$SB_KEY" ]] && echo "| (chave publicável não encontrada: medições do Supabase abaixo param no gateway com 401, ainda com a ida e volta de rede) | | |"
    ref="${SB_URL#https://}"; ref="${ref%%.*}"
    echo "| Supabase Auth: GET /auth/v1/user (igual ao getUser() do proxy) | $(sample_new -H "apikey: $SB_KEY" -H 'Authorization: Bearer invalido' "$SB_URL/auth/v1/user" | med) | $(sample_reuse "$SB_URL/auth/v1/user" -H "apikey: $SB_KEY" -H 'Authorization: Bearer invalido' | med) |"
    echo "| Supabase REST: consulta mínima | $(sample_new -H "apikey: $SB_KEY" "$SB_URL/rest/v1/profiles?select=id&limit=1" | med) | $(sample_reuse "$SB_URL/rest/v1/profiles?select=id&limit=1" -H "apikey: $SB_KEY" | med) |"
    jwks="$(curl -fsS "$SB_URL/auth/v1/.well-known/jwks.json" 2>/dev/null || echo '{}')"
    algs="$(grep -o '"alg":"[A-Z0-9]*"' <<<"$jwks" | sort -u | tr '\n' ' ')"
    region="$(curl -sI -H "apikey: $SB_KEY" "$SB_URL/rest/v1/" | grep -i '^sb-\|^x-sb\|^cf-ray' | tr -d '\r' | tr '\n' ' ')"
    echo
    echo "Projeto Supabase: \`$ref\`. Chaves JWKS publicadas: ${algs:-nenhuma (JWT simétrico: getClaims() recorre ao Auth pela rede)}."
    echo
    echo "Cabeçalhos de borda: \`${region:-—}\`"
  else
    echo
    echo "URL do Supabase não encontrada no JavaScript público (defina PERF_SUPABASE_URL)."
  fi
} | tee -a "$OUT"
exit 0
