import { ChatLoading } from "@/components/chat/ChatShell";

// Aparece no mesmo quadro do toque (pré-carregado com a lista) enquanto a
// rota chega do servidor: cabeçalho real e esqueleto do histórico.
export default function Loading() {
  return <ChatLoading kind="channel" />;
}
