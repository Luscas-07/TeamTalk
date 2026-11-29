"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ConversationSummary, Message, Profile, RealtimeStatus } from "@/lib/data";
import { useSession } from "./SessionProvider";
import { useT } from "./PreferencesProvider";
import { useToast } from "./ToastProvider";
import { clearHistory, patchHistory, setHistoryOwner } from "@/lib/data/history-cache";

type Listener = (m: Message, kind: "insert" | "update" | "resync") => void;

interface ChatState {
  conversations: ConversationSummary[];
  listStatus: "loading" | "ready" | "error";
  reload: () => Promise<void>;
  realtime: RealtimeStatus;
  people: Map<string, Profile>;
  addListener: (fn: Listener) => () => void;
  setActive: (id: string | null) => void;
  markLocalRead: (id: string) => void;
  upsertLocalMessage: (m: Message) => void;
  unreadByType: { direct: number; group: number; channel: number };
}

const Ctx = createContext<ChatState | null>(null);

export const NOTIFY_KEY = "tt-notify";
export const conversationHref = (c: Pick<ConversationSummary, "id" | "type">) =>
  `/${c.type === "direct" ? "conversas" : c.type === "group" ? "grupos" : "canais"}/${c.id}`;

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { api, profile } = useSession();
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [listStatus, setListStatus] = useState<ChatState["listStatus"]>("loading");
  const [realtime, setRealtime] = useState<RealtimeStatus>("connecting");
  const [people, setPeople] = useState<Map<string, Profile>>(new Map());
  const listeners = useRef(new Set<Listener>());
  const active = useRef<string | null>(null);
  const convRef = useRef(conversations);
  const peopleRef = useRef(people);
  const wasOffline = useRef(false);

  // Histórico em cache pertence ao usuário atual.
  setHistoryOwner(profile?.id ?? null);

  useEffect(() => {
    convRef.current = conversations;
  }, [conversations]);
  useEffect(() => {
    peopleRef.current = people;
  }, [people]);

  const reload = useCallback(async () => {
    try {
      const [list, ppl] = await Promise.all([
        api.listConversations(),
        api.listProfiles().then((rows) => rows.filter((p) => p.is_active !== false)),
      ]);
      // Remoção de participação revoga imediatamente as cópias locais de mensagens.
      const allowedIds = new Set(list.map((c) => c.id));
      if (convRef.current.some((c) => !allowedIds.has(c.id))) clearHistory();
      convRef.current = list;
      setConversations(list);
      setPeople(new Map(ppl.map((p) => [p.id, p])));
      setListStatus("ready");
    } catch {
      setListStatus((s) => (s === "ready" ? s : "error"));
    }
  }, [api]);

  useEffect(() => {
    // Carga inicial da lista de conversas.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  const notifyBrowser = useCallback(() => {
    try {
      if (localStorage.getItem(NOTIFY_KEY) !== "1") return;
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      if (!document.hidden) return;
      // Aviso genérico, sem remetente nem conteúdo (RNF-007).
      new Notification("TeamTalk", { body: t.notifications.genericPush, icon: "/icons/icon-192.png", tag: "tt-new-message" });
    } catch {
      /* navegador sem suporte */
    }
  }, [t]);

  const handleMessage = useCallback(
    (m: Message, kind: "insert" | "update") => {
      patchHistory(m, kind);
      listeners.current.forEach((fn) => fn(m, kind));
      const conv = convRef.current.find((c) => c.id === m.conversation_id);
      if (!conv) {
        void reload();
        return;
      }
      const mine = m.sender_id === profile?.id;
      setConversations((list) => {
        const next = list.map((c) => {
          if (c.id !== m.conversation_id) return c;
          if (kind === "insert") {
            return {
              ...c,
              last_message_body: m.body,
              last_message_sender_id: m.sender_id,
              last_message_deleted: false,
              last_message_has_attachment: !!m.attachment_path,
              last_message_at: m.created_at,
              unread_count: !mine && active.current !== c.id ? c.unread_count + 1 : c.unread_count,
            };
          }
          if (m.deleted_at && c.last_message_at === m.created_at) {
            return { ...c, last_message_deleted: true, last_message_body: null, last_message_has_attachment: false };
          }
          return c;
        });
        return kind === "insert"
          ? next.sort((a, b) => (b.last_message_at ?? b.created_at).localeCompare(a.last_message_at ?? a.created_at))
          : next;
      });
      if (kind === "insert" && !mine && active.current !== m.conversation_id) {
        const sender = peopleRef.current.get(m.sender_id)?.full_name ?? "TeamTalk";
        const where = conv.type === "direct" ? sender : `${conv.name} · ${sender}`;
        toast.show({
          tone: "info",
          title: t.notifications.newMessageFrom(where),
          body: m.body ?? (m.attachment_path ? t.list.attachment : undefined),
          action: { label: t.common.open, onClick: () => router.push(conversationHref(conv)) },
        });
        notifyBrowser();
      }
    },
    [profile?.id, reload, router, t, toast, notifyBrowser],
  );

  useEffect(() => {
    const unsubscribe = api.subscribe({
      onMessage: handleMessage,
      onMembershipChange: () => {
        clearHistory();
        void reload();
      },
      onStatus: (s) => {
        setRealtime(s);
        if (s === "offline") wasOffline.current = true;
        if (s === "online" && wasOffline.current) {
          wasOffline.current = false;
          // Recupera o que chegou durante a queda de conexão.
          void reload();
          clearHistory();
          listeners.current.forEach((fn) => fn({} as Message, "resync"));
          toast.show({ tone: "success", title: t.common.reconnected });
        }
      },
    });
    const off = () => {
      wasOffline.current = true;
      setRealtime("offline");
    };
    window.addEventListener("offline", off);
    return () => {
      unsubscribe();
      window.removeEventListener("offline", off);
    };
  }, [api, handleMessage, reload, t, toast]);

  const addListener = useCallback((fn: Listener) => {
    listeners.current.add(fn);
    return () => void listeners.current.delete(fn);
  }, []);

  const setActive = useCallback((id: string | null) => {
    active.current = id;
  }, []);

  const markLocalRead = useCallback((id: string) => {
    setConversations((list) => list.map((c) => (c.id === id && c.unread_count ? { ...c, unread_count: 0 } : c)));
  }, []);

  const upsertLocalMessage = useCallback((m: Message) => {
    setConversations((list) =>
      list
        .map((c) =>
          c.id === m.conversation_id && (!c.last_message_at || c.last_message_at <= m.created_at)
            ? {
                ...c,
                last_message_body: m.body,
                last_message_sender_id: m.sender_id,
                last_message_deleted: !!m.deleted_at,
                last_message_has_attachment: !!m.attachment_path,
                last_message_at: m.created_at,
              }
            : c,
        )
        .sort((a, b) => (b.last_message_at ?? b.created_at).localeCompare(a.last_message_at ?? a.created_at)),
    );
  }, []);

  const unreadByType = useMemo(() => {
    const acc = { direct: 0, group: 0, channel: 0 };
    for (const c of conversations) acc[c.type] += c.unread_count;
    return acc;
  }, [conversations]);

  const value = useMemo(
    () => ({ conversations, listStatus, reload, realtime, people, addListener, setActive, markLocalRead, upsertLocalMessage, unreadByType }),
    [conversations, listStatus, reload, realtime, people, addListener, setActive, markLocalRead, upsertLocalMessage, unreadByType],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useChat() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useChat fora do ChatProvider");
  return v;
}
