"use client";
import { config } from "../config";
import type { TeamTalkApi } from "./api";
import { DemoApi } from "./demo-api";
import { SupabaseApi } from "./supabase-api";

let instance: TeamTalkApi | null = null;

export function getApi(): TeamTalkApi {
  if (!instance) instance = config.demoMode ? new DemoApi() : new SupabaseApi();
  return instance;
}

export * from "./types";
export { MAX_ATTACHMENT_BYTES, MIN_PASSWORD_LENGTH } from "./api";
export type { TeamTalkApi } from "./api";
