"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getRequiredPublicSupabaseEnv } from "./env";

let browserClient: SupabaseClient | null = null;

export function getBrowserSupabaseClient() {
  if (browserClient) {
    return browserClient;
  }

  const env = getRequiredPublicSupabaseEnv();
  browserClient = createClient(env.url, env.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return browserClient;
}
