function readRequiredEnv(key: string) {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

export function getPublicSupabaseEnv() {
  const env = {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    publishableKey:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      "",
  };

  return {
    ...env,
    isConfigured: Boolean(env.url && env.publishableKey),
  };
}

export function getRequiredPublicSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    "";

  if (!url) {
    throw new Error("Missing required environment variable: NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!publishableKey) {
    throw new Error(
      "Missing required environment variable: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  }

  return {
    url,
    publishableKey,
  };
}

export function getServerSupabaseEnv() {
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    serviceKey,
    isConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && serviceKey),
  };
}

export function getRequiredServerSupabaseEnv() {
  return {
    url: readRequiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
    serviceKey:
      process.env.SUPABASE_SECRET_KEY ?? readRequiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
  };
}
