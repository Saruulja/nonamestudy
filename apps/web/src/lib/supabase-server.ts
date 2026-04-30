import { createClient } from "@supabase/supabase-js";

import { getRequiredServerSupabaseEnv } from "./env";

export function getServerSupabaseClient() {
  const env = getRequiredServerSupabaseEnv();

  return createClient(env.url, env.serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
