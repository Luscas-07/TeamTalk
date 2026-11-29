import { afterEach, describe, expect, it } from "vitest";
import type { TeamTalkApi } from "../data/api";
import type { Message } from "../data/types";
import {
  cachedHistory, clearHistory, getHistoryGeneration, loadHistory,
  rememberHistory, setHistoryOwner,
} from "../data/history-cache";

afterEach(() => setHistoryOwner(null));

describe("cache de histórico e revogação de acesso", () => {
  it("impede que o unmount restaure mensagens depois da invalidação", () => {
    setHistoryOwner("user-a");
    const epoch = getHistoryGeneration();
    rememberHistory("conversation", [], epoch);
    expect(cachedHistory("conversation")).toEqual([]);

    clearHistory();
    rememberHistory("conversation", [], epoch);
    expect(cachedHistory("conversation")).toBeNull();
  });

  it("isola mensagens de contas diferentes", () => {
    setHistoryOwner("user-a");
    const oldEpoch = getHistoryGeneration();
    rememberHistory("conversation", [], oldEpoch);
    setHistoryOwner("user-b");

    expect(cachedHistory("conversation")).toBeNull();
    rememberHistory("conversation", [], oldEpoch);
    expect(cachedHistory("conversation")).toBeNull();
  });

  it("não armazena resposta de consulta iniciada antes de revogar o cache", async () => {
    setHistoryOwner("user-a");
    let complete!: (rows: Message[]) => void;
    const pending = new Promise<Message[]>((resolve) => { complete = resolve; });
    const api = { listMessages: () => pending } as unknown as TeamTalkApi;
    const request = loadHistory(api, "conversation", { bounded: false });

    clearHistory();
    complete([]);
    await request;
    expect(cachedHistory("conversation")).toBeNull();
  });
});
